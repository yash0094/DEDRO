// DEDRO phone app: runs the Cloudflare bot check and hands the one-time pass back to the app. Nothing is stored.
(function () {
  var key = new URLSearchParams(location.search).get('k') || '0x4AAAAAAGf0aLBCDOFsLqfO';
  function post(t) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ t: t })); }
  window.dedroReady = function () {
    window.turnstile.render('#c', {
      sitekey: key, theme: 'dark',
      callback: function (t) { post(t); },
      'expired-callback': function () { post(null); },
      'error-callback': function () { post(null); return true; },
    });
  };
})();
