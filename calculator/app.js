(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var unit = 'm', shown = {}, C = 100;
  var amt = $('amt'), rate = $('rate'), ten = $('ten');

  function kes(n) { return 'KSh ' + Math.round(n).toLocaleString('en-KE'); }
  function num(s) { return parseFloat(String(s).replace(/[^\d.]/g, '')) || 0; }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function tween(id, to) {
    var el = $(id), from = shown[id] || 0, t0 = performance.now(), d = 500;
    shown[id] = to;
    if (el._r) cancelAnimationFrame(el._r);
    (function step(t) {
      var p = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = kes(from + (to - from) * e);
      if (p < 1) el._r = requestAnimationFrame(step);
    })(t0);
  }

  function months() { return Math.round(unit === 'y' ? +ten.value * 12 : +ten.value); }

  function emiOf(P, annual, n) {
    var r = annual / 12 / 100;
    if (r === 0) return P / n;
    var f = Math.pow(1 + r, n);
    return P * r * f / (f - 1);
  }

  function render() {
    var P = +amt.value, a = +rate.value, n = months();
    var emi = emiOf(P, a, n), total = emi * n, interest = total - P;
    tween('emi', emi); tween('pri', P); tween('int', interest); tween('tot', total);
    var share = total ? interest / total * 100 : 0;
    $('pct').textContent = share.toFixed(1) + '%';
    // donut: principal arc then interest arc
    $('ringP').style.strokeDasharray = (100 - share) + ' ' + 100;
    $('ringI').style.strokeDasharray = share + ' ' + 100;
    $('ringI').style.strokeDashoffset = -(100 - share);
    buildSchedule(P, a, n, emi);
  }

  function buildSchedule(P, a, n, emi) {
    if ($('sched').hidden) { $('rows').dataset.stale = '1'; return; }
    var r = a / 12 / 100, bal = P, html = '';
    for (var i = 1; i <= n; i++) {
      var it = bal * r, pr = emi - it; bal = Math.max(0, bal - pr);
      html += '<tr><td>' + i + '</td><td>' + Math.round(pr).toLocaleString('en-KE') + '</td><td>' +
              Math.round(it).toLocaleString('en-KE') + '</td><td>' + Math.round(bal).toLocaleString('en-KE') + '</td></tr>';
    }
    $('rows').innerHTML = html; $('rows').dataset.stale = '';
  }

  function syncInputs() {
    $('amtN').value = (+amt.value).toLocaleString('en-KE');
    $('rateN').value = rate.value;
    $('tenN').value = ten.value;
  }
  function update() { syncInputs(); render(); }

  amt.oninput = rate.oninput = ten.oninput = update;
  function bind(numId, range, parse) {
    var el = $(numId);
    el.addEventListener('change', function () {
      range.value = clamp(parse(num(el.value)), +range.min, +range.max);
      update();
    });
    el.addEventListener('focus', function () { el.select(); });
  }
  bind('amtN', amt, function (v) { return Math.round(v / 5000) * 5000 || 5000; });
  bind('rateN', rate, function (v) { return v; });
  bind('tenN', ten, function (v) { return Math.round(v) || 1; });

  function setUnit(u) {
    var m = months();
    unit = u;
    Array.prototype.forEach.call($('unit').children, function (b) { b.classList.toggle('on', b.dataset.u === u); });
    if (u === 'y') { ten.min = 1; ten.max = 30; ten.value = clamp(Math.round(m / 12), 1, 30); }
    else { ten.min = 1; ten.max = 360; ten.value = clamp(m, 1, 360); }
    $('tMin').textContent = '1'; $('tMax').textContent = ten.max;
    update();
  }
  $('unit').onclick = function (e) { if (e.target.dataset.u) setUnit(e.target.dataset.u); };

  $('toggle').onclick = function () {
    var open = $('sched').hidden;
    $('sched').hidden = !open;
    this.textContent = open ? 'Hide repayment schedule' : 'Show repayment schedule';
    this.setAttribute('aria-expanded', open);
    if (open) render();
  };

  amt.value = 100000; rate.value = 14; ten.value = 12;
  setUnit('m');
})();
