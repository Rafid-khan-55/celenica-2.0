// Loads the rule and data files in the same order as index.html, for tests run with Node.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
[...html.matchAll(/<script src="(js\/(?:core|rules|data)\/[^"]+)"/g)]
  .forEach((m) => require(path.join(root, m[1])));

module.exports = { C: globalThis.Celenica, CONFIG: require("../config.js"), root, html };
