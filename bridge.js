/* Nyota Fund - WebView bridge for interstitial ads.
 *
 * The native app exposes window.KPBridge (the PHP pages call KPBridge.onPageLoad('intro')).
 * This bridge looks at what KPBridge really offers and uses, in order:
 *   1. a method whose name looks like an ad call (showInterstitial, showInterstitialAd, showAd, ...) - or the one
 *      forced with ?adMethod=NAME (remembered in localStorage)
 *   2. KPBridge.onPageLoad(<page name>)
 * It fires on every button press (before navigating) and, if no button press fired already, on page load.
 * Add ?debug=1 to any page to see an on-screen log of what KPBridge exposes and what was called.
 * Native may call NyotaBridge.onAdResult('closed') when the ad is dismissed; otherwise the page continues
 * after ~1.5 s. With no native bridge (plain browser) nothing waits.
 */
(function () {
  'use strict';
  var NAMES = { 's-auth': 'login', 's-edu': 'education', 's-guar': 'guarantors', 's-calc': 'calculator', 's-award': 'award', 's-review': 'review' };
  var pending = null, lastScreen = 's-auth', dbg = null;

  try {
    var q = /[?&]adMethod=([\w$]+)/.exec(location.search);
    if (q) localStorage.setItem('nyota_adMethod', q[1]);
  } catch (e) {}
  var DEBUG = /[?&]debug=1/.test(location.search);

  function log(msg) {
    if (!DEBUG) return;
    if (!dbg) {
      dbg = document.createElement('pre');
      dbg.style.cssText = 'position:fixed;left:0;right:0;bottom:0;max-height:38vh;overflow:auto;margin:0;padding:8px;background:#000c;color:#9f9;font:11px/1.35 monospace;z-index:99;white-space:pre-wrap';
      (document.body || document.documentElement).appendChild(dbg);
    }
    dbg.textContent += msg + '\n'; dbg.scrollTop = dbg.scrollHeight;
  }
  function kp() { return window.KPBridge || null; }
  function methods(k) {
    var out = [];
    try { for (var n in k) if (typeof k[n] === 'function') out.push(n); } catch (e) {}
    return out;
  }
  function pick(k) {
    var forced; try { forced = localStorage.getItem('nyota_adMethod'); } catch (e) {}
    if (forced && typeof k[forced] === 'function') return forced;
    var m = methods(k), pri = ['showInterstitial', 'showInterstitialAd', 'showAd', 'loadAndShowInterstitial', 'showInterstitialAds'];
    for (var i = 0; i < pri.length; i++) if (typeof k[pri[i]] === 'function') return pri[i];
    for (var j = 0; j < m.length; j++) if (/interstitial|showad|^ad/i.test(m[j])) return m[j];
    return null;
  }
  // The Nyota/Jobs app exposes window.Android; its ad method is Android.showInterstitial(placement)
  function droid() { return (window.Android && typeof window.Android.showInterstitial === 'function') ? window.Android : null; }
  function hasNative() {
    return !!droid() || !!kp() || !!(window.NyotaAndroid && window.NyotaAndroid.showInterstitial) ||
           !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) ||
           !!window.ReactNativeWebView;
  }
  function finish(status) {
    if (!pending) return;
    clearTimeout(pending.t);
    var r = pending.resolve; pending = null;
    log('-> continue (' + status + ')');
    r(status || 'closed');
  }
  function fire(page) {                      // returns true if something native was called
    var k = kp();
    try {
      if (droid()) { log('call Android.showInterstitial("' + page + '")'); window.Android.showInterstitial(page); return 'app'; }
      if (k) {
        var m = pick(k);
        if (m) { log('call KPBridge.' + m + '("' + page + '")'); k[m](page); return true; }
        if (typeof k.onPageLoad === 'function') { log('call KPBridge.onPageLoad("' + page + '")'); k.onPageLoad(page); return true; }
        log('KPBridge has no usable method');
      }
      if (window.NyotaAndroid && window.NyotaAndroid.showInterstitial) { window.NyotaAndroid.showInterstitial(page); return true; }
      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) {
        window.webkit.messageHandlers.nyota.postMessage({ action: 'showInterstitial', placement: page }); return true;
      }
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ action: 'showInterstitial', placement: page })); return true;
      }
    } catch (e) { log('error: ' + e); }
    return false;
  }

  // Button press: fire the ad hook for the page we are about to show, then continue.
  function showInterstitial(target, inPlace) {
    if (pending) return pending.promise;
    var name = NAMES[target] || (inPlace ? NAMES[lastScreen] : 'button_click');
    if (!hasNative()) return Promise.resolve('no_bridge');
    var p = {};
    p.promise = new Promise(function (res) { p.resolve = res; });
    pending = p;
    fire.last = fire(name);
    if (!fire.last) { finish('failed'); return p.promise; }
    try { sessionStorage.setItem('nyota_fired', NAMES[target] || ''); } catch (e) {}
    var viaApp = fire.last === 'app';
    p.t = setTimeout(function () { finish('timeout'); }, viaApp ? 20000 : 1500);   // app answers via onAdResult
    return p.promise;
  }

  window.NyotaBridge = {
    showInterstitial: showInterstitial,
    isNative: hasNative,
    setScreen: function (s) { lastScreen = s; },
    pageLoad: function (screen) {
      var name = NAMES[screen] || screen, fired = null;
      try { fired = sessionStorage.getItem('nyota_fired'); sessionStorage.removeItem('nyota_fired'); } catch (e) {}
      var k = kp();
      if (DEBUG) log('page ' + name + '; KPBridge ' + (k ? 'present, methods: [' + methods(k).join(', ') + ']' : 'MISSING'));
      if (fired === name) return;            // already fired by the button press that brought us here
      if (droid()) return;                   // app drives ads from button presses (see Android.showInterstitial)
      if (k) fire(name);
    },
    onAdResult: function (r) { finish(r && r.status ? r.status : r); }
  };
})();
