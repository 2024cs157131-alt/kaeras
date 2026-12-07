/* Nyota Fund - WebView bridge for interstitial ads.
 * Native object (same one the PHP pages use): window.KPBridge
 *   - if it has showInterstitial(placement) it is called and the app answers via NyotaBridge.onAdResult('closed'|'failed')
 *   - otherwise KPBridge.onPageLoad('button_click:<screen>') is called (the hook the app already uses); the page
 *     continues ~1.2 s later or sooner if the app calls NyotaBridge.onAdResult(...)
 * Fallbacks: window.NyotaAndroid.showInterstitial, webkit.messageHandlers.nyota, ReactNativeWebView.postMessage.
 * With no native bridge (plain browser) the page never waits.
 */
(function () {
  'use strict';
  var TIMEOUT_MS = 20000, pending = null, lastScreen = 'screen';

  function kp() { return window.KPBridge || null; }
  function hasNative() {
    return !!kp() || !!(window.NyotaAndroid && window.NyotaAndroid.showInterstitial) ||
           !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) ||
           !!window.ReactNativeWebView;
  }
  function finish(status) {
    if (!pending) return;
    clearTimeout(pending.t);
    var r = pending.resolve; pending = null;
    r(status || 'closed');
  }
  function showInterstitial(placement, inPlace) {
    placement = placement || 'button_click';
    if (pending) return pending.promise;
    if (!hasNative()) return Promise.resolve('no_bridge');
    var p = {}, k = kp();
    p.promise = new Promise(function (res) { p.resolve = res; });
    pending = p;
    try {
      if (k && typeof k.showInterstitial === 'function') {
        p.t = setTimeout(function () { finish('timeout'); }, TIMEOUT_MS);
        k.showInterstitial(placement);
      } else if (k && typeof k.onPageLoad === 'function') {
        if (!inPlace) { finish('deferred'); return p.promise; }   // the next page's load calls onPageLoad
        p.t = setTimeout(function () { finish('triggered'); }, 1200);
        k.onPageLoad(placement + ':' + lastScreen);
      } else if (window.NyotaAndroid && window.NyotaAndroid.showInterstitial) {
        p.t = setTimeout(function () { finish('timeout'); }, TIMEOUT_MS);
        window.NyotaAndroid.showInterstitial(placement);
      } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) {
        p.t = setTimeout(function () { finish('timeout'); }, TIMEOUT_MS);
        window.webkit.messageHandlers.nyota.postMessage({ action: 'showInterstitial', placement: placement });
      } else {
        p.t = setTimeout(function () { finish('timeout'); }, TIMEOUT_MS);
        window.ReactNativeWebView.postMessage(JSON.stringify({ action: 'showInterstitial', placement: placement }));
      }
    } catch (e) { finish('failed'); }
    return p.promise;
  }

  window.NyotaBridge = {
    showInterstitial: showInterstitial,
    isNative: hasNative,
    pageLoad: function (name) {   // like the app's other pages: KPBridge.onPageLoad('<page>')
      try { var k = kp(); if (k && typeof k.onPageLoad === 'function' && typeof k.showInterstitial !== 'function') k.onPageLoad(name); } catch (e) {}
    },
    setScreen: function (s) { lastScreen = s; },
    onAdResult: function (r) { finish(r && r.status ? r.status : r); }
  };
})();
