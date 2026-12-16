# Nyota Fund loan site

Static, mobile-first site (HTML/CSS/JS). Host on GitHub Pages and load it in a WebView.

## Interstitial ad bridge (`bridge.js`)
Uses the app's existing `window.KPBridge`: calls `KPBridge.showInterstitial(placement)` if the app provides it, otherwise `KPBridge.onPageLoad('button_click:<screen>')` (the hook the PHP pages use), then continues after ~1.2 s or when the app calls `NyotaBridge.onAdResult('closed')`.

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
Submitting starts a countdown of 72 hours or less (random 1-72 h, stored in `localStorage`); the timer counts up from 00:00:00 and stops at the award; the ring is a seconds hand; at zero the status changes to **Awarded**.

## Withdrawals
Once **Awarded**, the user can request a withdrawal to an M-Pesa number. It stays **Pending approval** until approved.
Resolve it from your app/backend with `NyotaBridge.setWithdrawalStatus('approved' | 'rejected', optionalPhone)`.
Data is browser-local only; a real deployment needs a server to store requests and approve them.

## Native app (JobsInCanada Android project)
Add `Android.showInterstitial(placement)` to `WebActivity.WebAppInterface` (see `android/WebActivity.patch`). The site calls it on
every button press and waits for the app to call back `NyotaBridge.onAdResult('closed'|'failed'|'skipped')`.
The app's own "every 2nd page" counter is switched off in the patch so ads aren't doubled.
Make sure `json_config_url` (`i.json`) has `"url"` pointing at this site.

## Debugging the ad trigger
Open any page with `?debug=1` inside the app to see what `KPBridge` exposes and what was called.
If your native ad method has a different name, open once with `?adMethod=YourMethodName` (remembered).
Minimum repayment period is 3 months (3-6 offered).
