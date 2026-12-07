/* Nyota Fund – demo front-end. Data is kept in this browser's localStorage only. */
(function () {
  'use strict';
  // Each step is its own page; elements that live on other pages resolve to a detached dummy so shared code stays safe.
  var $ = function (id) { return document.getElementById(id) || document.createElement('div'); };
  var CUR = document.body.getAttribute('data-page');
  var PAGES = { 's-auth': 'index.html', 's-edu': 'education.html', 's-guar': 'guarantors.html', 's-calc': 'calculator.html', 's-award': 'award.html', 's-review': 'review.html' };
  var KEY = 'nyota_users', SESS = 'nyota_session';
  var ORDER = ['s-auth', 's-edu', 's-guar', 's-calc', 's-award', 's-review'];
  var WINDOW = 72 * 3600 * 1000; // award decision window
  var RATE = 10; // flat % of principal
  var term = 3, MIN_TERM = 3;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(u) { try { localStorage.setItem(KEY, JSON.stringify(u)); } catch (e) {} }
  function sess() { try { return localStorage.getItem(SESS); } catch (e) { return null; } }
  function setSess(p) { try { p ? localStorage.setItem(SESS, p) : localStorage.removeItem(SESS); } catch (e) {} }
  function me() { return load()[sess()]; }
  function update(patch) { var u = load(), p = sess(); u[p] = Object.assign(u[p], patch); save(u); return u[p]; }
  function kes(n) { return 'KSh ' + Math.round(n).toLocaleString('en-KE'); }
  function digits(s) { return (s || '').replace(/\D/g, ''); }
  function validPhone(s) { return /^(07|01)\d{8}$/.test(digits(s)); }
  function validId(s) { return /^\d{7,8}$/.test(digits(s)); }

  function hash(str) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    }
    var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Promise.resolve('f' + h);
  }

  /* ---------- navigation ---------- */
  var busy = false;
  function goto(id) { window.location.href = PAGES[id]; }
  // go(): show an interstitial (via the WebView bridge) then open the next page
  function go(id) {
    if (busy) return;
    busy = true; $('adwait').hidden = false;
    var done = function () { goto(id); };
    window.NyotaBridge.showInterstitial(id).then(done, done);
  }
  // gate(): same, for a button that stays on the page
  function gate(cb) {
    if (busy) return;
    busy = true; $('adwait').hidden = false;
    var done = function () { busy = false; $('adwait').hidden = true; cb(); };
    window.NyotaBridge.showInterstitial(CUR, true).then(done, done);
  }
  function show(id) {
    if (id !== CUR) return goto(id);
    window.scrollTo(0, 0);
    if (id === 's-calc') calc(true);
    if (id === 's-award') runAward();
    if (id === 's-review') fillReview();
  }
  document.addEventListener('click', function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute('data-back')) {
      go(ORDER[Math.max(0, ORDER.indexOf(CUR) - 1)]);
    }
  });

  /* ---------- auth ---------- */
  var mode = 'signup';
  function setMode(m) {
    mode = m;
    var su = m === 'signup';
    Array.prototype.forEach.call(document.querySelectorAll('.signup-only'), function (e) { e.style.display = su ? '' : 'none'; });
    $('authTitle').textContent = su ? 'Create your account' : 'Welcome back';
    $('authBtn').textContent = su ? 'Sign up' : 'Log in';
    $('authSwitchText').textContent = su ? 'Already have an account?' : 'New here?';
    $('authSwitch').textContent = su ? 'Log in' : 'Sign up';
    $('authErr').textContent = '';
  }
  $('authSwitch').onclick = function (e) { e.preventDefault(); setMode(mode === 'signup' ? 'login' : 'signup'); };

  $('authForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('authErr'), phone = digits($('phone').value), pass = $('pass').value, users = load();
    err.textContent = '';
    if (!validPhone(phone)) return err.textContent = 'Enter a valid phone number, e.g. 0712345678.';
    if (pass.length < 6) return err.textContent = 'Password must be at least 6 characters.';
    if (mode === 'signup') {
      var name = $('name').value.trim().replace(/\s+/g, ' '), id = digits($('idno').value);
      if (name.split(' ').length < 2) return err.textContent = 'Enter your full name (at least two names).';
      if (!validId(id)) return err.textContent = 'ID number must be 7 or 8 digits.';
      if (users[phone]) return err.textContent = 'This phone number is already registered. Please log in.';
      hash(phone + ':' + pass).then(function (h) {
        users[phone] = { name: name, phone: phone, id: id, pw: h, status: 'draft' };
        save(users); setSess(phone); go('s-edu');
      });
    } else {
      if (!users[phone]) return err.textContent = 'No account found for this number.';
      hash(phone + ':' + pass).then(function (h) {
        if (users[phone].pw !== h) return err.textContent = 'Incorrect password.';
        setSess(phone); resume(true);
      });
    }
  };

  function resume(ad) {
    var u = me(), nav = ad ? go : show;
    if (!u) return show('s-auth');
    if (u.status === 'in_review') return nav('s-review');
    if (u.guarantors) return nav('s-calc');
    if (u.edu) return nav('s-guar');
    nav('s-edu');
  }

  /* ---------- education ---------- */
  $('eduForm').onsubmit = function (e) {
    e.preventDefault();
    var lv = $('level').value, sc = $('school').value.trim(), yr = $('year').value, oc = $('occ').value, err = $('eduErr');
    var y = parseInt(yr, 10), now = new Date().getFullYear();
    if (!lv) return err.textContent = 'Select your highest level of education.';
    if (sc.length < 3) return err.textContent = 'Enter the institution you attended.';
    if (!(y >= 1960 && y <= now)) return err.textContent = 'Enter a valid completion year.';
    if (!oc) return err.textContent = 'Select your occupation.';
    err.textContent = '';
    update({ edu: { level: +lv, school: sc, year: y, occ: +oc } });
    go('s-guar');
  };

  /* ---------- guarantors ---------- */
  $('guarForm').onsubmit = function (e) {
    e.preventDefault();
    var u = me(), err = $('guarErr'), gs = [];
    for (var i = 1; i <= 2; i++) {
      var g = { name: $('g' + i + 'n').value.trim(), phone: digits($('g' + i + 'p').value), id: digits($('g' + i + 'i').value), rel: $('g' + i + 'r').value };
      if (g.name.split(' ').length < 2) return err.textContent = 'Guarantor ' + i + ': enter their full name.';
      if (!validPhone(g.phone)) return err.textContent = 'Guarantor ' + i + ': invalid phone number.';
      if (!validId(g.id)) return err.textContent = 'Guarantor ' + i + ': ID must be 7 or 8 digits.';
      if (!g.rel) return err.textContent = 'Guarantor ' + i + ': select a relationship.';
      if (g.phone === u.phone || g.id === u.id) return err.textContent = 'You cannot guarantee yourself.';
      gs.push(g);
    }
    if (gs[0].phone === gs[1].phone || gs[0].id === gs[1].id) return err.textContent = 'Guarantors must be two different people.';
    err.textContent = '';
    update({ guarantors: gs });
    go('s-calc');
  };

  /* ---------- calculator (animated) ---------- */
  var termsEl = $('terms');
  [3, 4, 5, 6].forEach(function (m) {   // minimum repayment period is 3 months
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = m + (m === 1 ? ' mo' : ' mos'); b.dataset.m = m;
    b.onclick = function () { term = m; calc(); };
    termsEl.appendChild(b);
  });

  var shown = {};
  function tween(id, to) {
    var el = $(id), from = shown[id] || 0, t0 = performance.now(), dur = 500;
    shown[id] = to;
    if (el._raf) cancelAnimationFrame(el._raf);
    (function step(t) {
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = kes(from + (to - from) * e);
      if (p < 1) el._raf = requestAnimationFrame(step);
    })(t0);
  }
  function calc(init) {
    var a = +$('amt').value, i = a * RATE / 100 * 1, tot = a + i; // flat 10% on principal
    Array.prototype.forEach.call(termsEl.children, function (c) { c.classList.toggle('on', +c.dataset.m === term); });
    $('rateOut').textContent = RATE;
    tween('amtOut', a); tween('intOut', i); tween('monOut', tot / term); tween('totOut', tot);
    $('bar').style.width = (a / tot * 100) + '%';
    if (!init) { var u = me(); if (u) update({ loan: { amount: a, term: term } }); }
  }
  $('amt').oninput = function () { calc(); };
  $('calcNext').onclick = function () { calc(); go('s-award'); };

  /* ---------- award ---------- */
  // Limit between 10,000 and 50,000 from education level (1-5), occupation (1-4) and guarantors.
  function limitFor(u) {
    var pts = u.edu.level * 3 + u.edu.occ * 2 + (u.guarantors ? 4 : 0); // 9 .. 27
    var frac = (pts - 9) / (27 - 9);
    var raw = 10000 + frac * 40000;
    return Math.min(50000, Math.max(10000, Math.round(raw / 1000) * 1000));
  }
  function runAward() {
    var u = me(); if (!u || !u.loan) return;
    $('aSpin').hidden = false; $('aBody').hidden = true;
    setTimeout(function () {
      var limit = limitFor(u), req = u.loan.amount, got = Math.min(req, limit), tot = got * (1 + RATE / 100);
      var tm = Math.max(MIN_TERM, u.loan.term | 0);
      update({ award: { limit: limit, amount: got, term: tm, total: tot } });
      $('aSpin').hidden = true; $('aBody').hidden = false;
      tween('limitOut', limit);
      $('reqOut').textContent = kes(req); $('awOut').textContent = kes(got);
      $('awTerm').textContent = Math.max(MIN_TERM, u.loan.term | 0) + ' months';
      $('awTot').textContent = kes(tot);
      $('awardNote').textContent = req > limit ? 'You asked for ' + kes(req) + ', so we have awarded your maximum limit.' : 'Your requested amount is fully approved.';
      confetti();
    }, 1800);
  }
  function confetti() {
    var c = $('confetti'), cols = ['#14a37a', '#f2b134', '#0b6b4f', '#e86a5c', '#5aa9e6'];
    c.innerHTML = '';
    for (var i = 0; i < 36; i++) {
      var p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = cols[i % cols.length];
      p.style.animationDelay = Math.random() * .6 + 's';
      c.appendChild(p);
    }
  }
  $('submitApp').onclick = function () {
    var now = Date.now();
    // award is decided within 72 hours or less: pick 1h-72h
    var span = (1 + Math.random() * 71) * 3600 * 1000;
    update({ status: 'in_review', submittedAt: now, deadline: now + Math.round(span) });
    go('s-review');
  };

  /* ---------- in review ---------- */
  var C = 2 * Math.PI * 52;
  function fillReview() {
    var u = me(); if (!u) return;
    if (u.status === 'in_review' && !u.deadline) { // application made before the timer existed
      var base = u.submittedAt || Date.now();
      u = update({ deadline: base + Math.round((1 + Math.random() * 71) * 3600 * 1000) });
    }
    var a = u.award || {};
    $('rName').textContent = u.name;
    $('rPhone').textContent = u.phone.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3');
    $('rId').textContent = u.id;
    $('rLoan').textContent = a.amount ? kes(a.amount) + ' · ' + a.term + ' mo' : '—';
    $('sweep').style.strokeDasharray = C;
    tickTimer();
  }
  function renderWithdraw(u, awarded) {
    var w = u.withdrawal, a = u.award || {};
    $('wCard').hidden = !awarded;
    if (!awarded) return;
    $('wForm').hidden = !!w; $('wStatus').hidden = !w;
    if (!w) {
      $('wAmt').textContent = kes(a.amount || 0);
      if (!$('wPhone').value) $('wPhone').value = u.phone;
    } else {
      $('wsAmt').textContent = kes(w.amount);
      $('wsPhone').textContent = w.phone.replace(/(\d{4})(\d{3})(\d{3})/, '$1 $2 $3');
      $('wsTime').textContent = new Date(w.requestedAt).toLocaleString('en-KE');
      var ok = w.status === 'approved', b = $('wsBadge');
      b.textContent = ok ? 'Approved – sent' : w.status === 'rejected' ? 'Rejected' : 'Pending approval';
      b.className = 'badge' + (ok ? ' ok' : '');
    }
  }
  $('wBtn').onclick = function () {
    var u = me(), ph = digits($('wPhone').value);
    if (!validPhone(ph)) return $('wErr').textContent = 'Enter a valid M-Pesa number.';
    $('wErr').textContent = '';
    gate(function () {
      update({ withdrawal: { amount: u.award.amount, phone: ph, requestedAt: Date.now(), status: 'pending' } });
      tickTimer();
    });
  };
  function p2(n) { return ('0' + n).slice(-2); }
  // Counts UP from 00:00:00 when the application is submitted and stops when the award is given.
  function tickTimer() {
    var u = me(); if (!u || !u.deadline) return;
    var start = u.submittedAt || (u.deadline - WINDOW), now = Date.now();
    var done = now >= u.deadline;
    var s = Math.floor((Math.min(now, u.deadline) - start) / 1000);
    $('digits').textContent = p2(Math.floor(s / 3600)) + ':' + p2(Math.floor(s % 3600 / 60)) + ':' + p2(s % 60);
    var st = $('rStatus');
    st.textContent = done ? 'Awarded' : 'In review';
    st.className = 'badge' + (done ? ' ok' : '');
    $('tlabel').textContent = done ? 'Award given' : 'Time since submission';
    $('digits').style.animation = done ? 'none' : '';
    renderWithdraw(u, done);
  }
  setInterval(function () { if (CUR === 's-review') tickTimer(); }, 1000);
  // ring = seconds hand: one smooth revolution per minute
  (function ring() {
    var u = me();
    if (CUR === 's-review' && u && u.deadline) {
      var start = u.submittedAt || (u.deadline - WINDOW), el = Math.min(Date.now(), u.deadline) - start;
      var f = Date.now() >= u.deadline ? 1 : (el % 60000) / 60000;
      $('sweep').style.strokeDashoffset = C * (1 - f);
    }
    requestAnimationFrame(ring);
  })();

  $('logout').onclick = function () { setSess(null); window.location.href = 'index.html#login'; };

  // Called by your backend/native app to resolve a pending withdrawal: 'approved' | 'rejected'
  window.NyotaBridge.setWithdrawalStatus = function (status, phone) {
    var users = load(), p = phone || sess();
    if (!users[p] || !users[p].withdrawal) return false;
    users[p].withdrawal.status = status; save(users); return true;
  };

  /* ---------- USSD dial button ---------- */
  $('dialBtn').addEventListener('click', function () {
    $('dialMsg').textContent = "If the dialer didn't open, dial *254# manually.";
  });
  $('copyCode').onclick = function () {
    var done = function () { $('dialMsg').textContent = 'Copied *254# – paste it in your phone dialer.'; };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText('*254#').then(done, fallback);
    } catch (e) {}
    fallback();
    function fallback() {
      var t = document.createElement('textarea'); t.value = '*254#'; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { $('dialMsg').textContent = 'Dial *254# on your phone.'; }
      document.body.removeChild(t);
    }
  };

  /* ---------- start ---------- */
  window.NyotaBridge.setScreen(CUR);
  (function boot() {
    var u = me(), idx = ORDER.indexOf(CUR);
    if (CUR === 's-auth') {
      setMode(window.location.hash === '#login' ? 'login' : 'signup');
      if (u && window.location.hash !== '#login') return resume(false);
      return window.NyotaBridge.pageLoad(CUR);
    }
    if (!u) return goto('s-auth');
    var allowed = u.status === 'in_review' ? 5 : u.loan ? 4 : u.guarantors ? 3 : u.edu ? 2 : 1;
    if (u.status === 'in_review' ? CUR !== 's-review' : idx > allowed) return goto(ORDER[allowed]);
    window.NyotaBridge.pageLoad(CUR);   // same hook the app's other pages call: KPBridge.onPageLoad(name)
    show(CUR);
  })();
})();
