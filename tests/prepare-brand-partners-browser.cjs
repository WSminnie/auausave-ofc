// Local fixture only. The Supabase SDK, configuration and adapter are never loaded.
const fs = require("node:fs");
const path = require("node:path");

function fixtureHtml(entry = "index.html") {
  return fs.readFileSync(path.join(__dirname, "..", entry), "utf8")
    .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase|\/?supabase-)[^"]*"[^>]*><\/script>/g, "")
    .replace(/<link rel="preload" as="script"[^>]*>/g, "")
    .replace("</body>", '<script src="/tests/brand-partners-browser-fixture.js"></script></body>');
}

if (require.main === module) {
  fs.mkdirSync("tmp", { recursive: true });
  fs.writeFileSync("tmp/brand-partners-browser.html", fixtureHtml());
  console.log("Open /tmp/brand-partners-browser.html#presenters (mock data; no Supabase).");
}
module.exports = { fixtureHtml };
