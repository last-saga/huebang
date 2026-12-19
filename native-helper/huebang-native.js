/*
 * huebang-native.js — tiny bridge between the single-file game and Capacitor plugins.
 * No bundler needed: inside the native app Capacitor injects window.Capacitor.Plugins.<Name>
 * for every installed native plugin (checked in Capacitor 7.6.11's iOS JSExport.swift and
 * Android JSExport.java). In a normal browser every call falls back or does nothing.
 *
 * Use: paste this into the game's <script> (or include it before the game script), then call
 *   HuebangNative.ready()        once the first screen is drawn
 *   HuebangNative.pop()          on each ring pop (throttled)
 *   HuebangNative.bigChain()     on a big combo
 *   HuebangNative.win()          on level clear
 *   HuebangNative.share(text)    for the daily emoji card  -> returns "shared" | "copied" | "failed"
 *   HuebangNative.setHaptics(on) from the settings toggle
 */
(function (w) {
  var cap = w.Capacitor;
  var isNative = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  var P = (cap && cap.Plugins) || {};
  var hapticsOn = true;
  var lastPop = 0;

  function safe(p) { if (p && typeof p.catch === "function") p.catch(function () {}); }

  function impact(style) {
    if (!hapticsOn) return;
    if (isNative && P.Haptics) { safe(P.Haptics.impact({ style: style })); return; }  // "LIGHT" | "MEDIUM" | "HEAVY"
    if (w.navigator && typeof w.navigator.vibrate === "function") {
      try { w.navigator.vibrate(style === "HEAVY" ? 30 : style === "MEDIUM" ? 18 : 8); } catch (e) {}
    }
  }

  w.HuebangNative = {
    isNative: isNative,
    platform: cap && typeof cap.getPlatform === "function" ? cap.getPlatform() : "web",

    ready: function () {
      if (!isNative) return;
      if (P.StatusBar) safe(P.StatusBar.hide());          // fullscreen look
      if (P.SplashScreen) safe(P.SplashScreen.hide());    // no-op if it already auto-hid
    },

    setHaptics: function (on) { hapticsOn = !!on; },

    pop: function () {
      var now = Date.now();
      if (now - lastPop < 45) return;                     // avoid a buzz storm during long chains
      lastPop = now;
      impact("LIGHT");
    },

    bigChain: function () { impact("MEDIUM"); },

    win: function () {
      if (!hapticsOn) return;
      if (isNative && P.Haptics) { safe(P.Haptics.notification({ type: "SUCCESS" })); return; }
      impact("HEAVY");
    },

    // Android System WebView is generally reported not to support navigator.share,
    // so: native Share plugin if installed (@capacitor/share) -> Web Share -> clipboard.
    share: function (text) {
      if (isNative && P.Share) {
        return P.Share.share({ text: text }).then(function () { return "shared"; }, function () { return "failed"; });
      }
      if (w.navigator && typeof w.navigator.share === "function") {
        return w.navigator.share({ text: text }).then(function () { return "shared"; }, function () { return copy(text); });
      }
      return copy(text);
    }
  };

  function copy(text) {
    if (w.navigator && w.navigator.clipboard && w.navigator.clipboard.writeText) {
      return w.navigator.clipboard.writeText(text).then(function () { return "copied"; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok ? "copied" : "failed";
    } catch (e) { return "failed"; }
  }
})(window);
