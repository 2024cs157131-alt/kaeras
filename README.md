# Nyota Fund loan site

Static, mobile-first site (HTML/CSS/JS). Host on GitHub Pages and load it in a WebView.

## Interstitial ad bridge (`bridge.js`)
Every forward/back button press calls `NyotaBridge.showInterstitial('button_click')` before the next screen.

**Native side – expose one of:**
- Android: `webView.addJavascriptInterface(obj, "NyotaAndroid")` with `@JavascriptInterface void showInterstitial(String placement)`
- iOS: `WKScriptMessageHandler` named `nyota`; message `{action:"showInterstitial", placement}`
- React Native: handle `onMessage` with the same JSON.

**When the ad closes/fails, call back into the page:**
```js
webView.evaluateJavascript("NyotaBridge.onAdResult('closed')", null); // or 'failed'
```
No native bridge, or no reply within 20 s, and the user simply continues.

## Award window
Submitting starts a 72-hour countdown (stored in `localStorage`); at zero the status changes to **Awarded**.
