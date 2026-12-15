// Catches a file that was renamed, added or removed without updating index.html.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { root, html } = require("./load.js");

const linked = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+|config\.js)"/g)].map((m) => m[1]);
const onDisk = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true })
  .filter((f) => /\.(js|css)$/.test(f)).map((f) => dir + "/" + f.replace(/\\/g, "/"));

test("every file linked in index.html exists", () => {
  linked.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f + " is missing"));
});
test("the privacy page exists and its style files do too", () => {
  const page = fs.readFileSync(path.join(root, "privacy.html"), "utf8");
  const footer = fs.readFileSync(path.join(root, "js/views/chrome.js"), "utf8");   // the footer is built there
  assert.ok(footer.includes('href: "privacy.html"'), "the footer does not link the privacy page");
  [...page.matchAll(/href="(css\/[^"]+)"/g)].forEach((m) => assert.ok(fs.existsSync(path.join(root, m[1])), m[1] + " is missing"));
});
test("every js and css file is linked in index.html", () => {
  [...onDisk("js"), ...onDisk("css")].forEach((f) => assert.ok(linked.includes(f), f + " is not linked"));
});
