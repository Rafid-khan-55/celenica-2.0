// A QR code drawn as SVG, with the vendored qrcode-generator. Nothing is sent anywhere.
(function (C) {
  "use strict";
  C.ui.qr = function (text, label) {
    var code = globalThis.qrcode(0, "M");
    code.addData(text);
    code.make();
    var n = code.getModuleCount(), d = "";
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (code.isDark(y, x)) d += "M" + x + " " + y + "h1v1h-1z";
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg"), path = document.createElementNS(ns, "path");
    // four squares of white around it, which scanners need
    svg.setAttribute("viewBox", "-4 -4 " + (n + 8) + " " + (n + 8));
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label || "QR code");
    path.setAttribute("d", d);
    path.setAttribute("fill", "#000");
    svg.append(path);
    return svg;
  };
})(globalThis.Celenica = globalThis.Celenica || {});
