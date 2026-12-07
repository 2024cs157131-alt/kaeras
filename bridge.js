/* Nyota Fund – WebView bridge.
 * JS -> native (first available is used):
 *   Android : window.NyotaAndroid.showInterstitial(placement)      (addJavascriptInterface name "NyotaAndroid")
 *   iOS     : window.webkit.messageHandlers.nyota.postMessage({action:'showInterstitial', placement})
 *   RN/Flutter-style : window.ReactNativeWebView.postMessage(JSON string of the same object)
 * native -> JS: when the ad is dismissed or fails, call
 *   window.NyotaBridge.onAdResult('closed')   // or 'failed' / 'clicked'
 *   (an object {status:'closed'} is also accepted)
 * If no native bridge exists (plain browser) or native never answers within TIMEOUT_MS,
 * the promise resolves so the user is never blocked.
 */
(function () {
  'use strict';
  var TIMEOUT_MS = 20000, pending = null;

  function hasNative() {
    return !!(window.NyotaAndroid && window.NyotaAndroid.showInterstitial) ||
           !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) ||
           !!window.ReactNativeWebView;
  }
  function finish(status) {
    if (!pending) return;
    clearTimeout(pending.t);
    var r = pending.resolve; pending = null;
    r(status || 'closed');
  }
  function showInterstitial(placement) {
    placement = placement || 'button_click';
    if (pending) return pending.promise;           // an ad is already in flight
    if (!hasNative()) return Promise.resolve('no_bridge');
    var p = {};
    p.promise = new Promise(function (res) { p.resolve = res; });
    p.t = setTimeout(function () { finish('timeout'); }, TIMEOUT_MS);
    pending = p;
    try {
      if (window.NyotaAndroid && window.NyotaAndroid.showInterstitial) {
        window.NyotaAndroid.showInterstitial(placement);
      } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nyota) {
        window.webkit.messageHandlers.nyota.postMessage({ action: 'showInterstitial', placement: placement });
      } else {
        window.ReactNativeWebView.postMessage(JSON.stringify({ action: 'showInterstitial', placement: placement }));
      }
    } catch (e) { finish('failed'); }
    return p.promise;
  }

  window.NyotaBridge = {
    showInterstitial: showInterstitial,
    isNative: hasNative,
    onAdResult: function (r) { finish(r && r.status ? r.status : r); }
  };
})();
