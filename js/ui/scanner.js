// The camera, reading QR codes with the vendored jsQR. The pictures never leave the phone.
// The camera stays on between people. C.scanner.stop() turns it off when the receiving page is left.
(function (C) {
  "use strict";
  var stream = null, timer = null, starting = null;

  function supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && globalThis.jsQR); }

  function stop() {
    clearInterval(timer);
    timer = null;
    starting = null;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  }

  // Shows the camera in `video` and calls onText with what a QR in view says.
  function start(video, onText, onFail) {
    clearInterval(timer);
    if (!supported()) return onFail();
    var ask = stream && stream.active ? Promise.resolve(stream) : starting || (starting =
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }));
    var mine = ask;
    ask.then(function (s) {
      // the page was left while the phone was asking for permission
      if (starting !== mine && stream !== s) return s.getTracks().forEach(function (t) { t.stop(); });
      stream = s;
      starting = null;
      video.srcObject = s;
      video.play().catch(function () { /* shown once the phone allows it */ });
      var canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
      clearInterval(timer);
      timer = setInterval(function () {
        if (!video.isConnected || !video.videoWidth) return;
        var scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        var image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        var found = globalThis.jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
        if (found && found.data) onText(found.data);
      }, 200);
    }, function () {
      starting = null;
      onFail();
    });
  }

  C.scanner = { start: start, stop: stop, pause: function () { clearInterval(timer); }, on: function () { return !!stream; } };
})(globalThis.Celenica = globalThis.Celenica || {});
