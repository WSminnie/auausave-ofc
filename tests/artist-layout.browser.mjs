import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const origin = "http://127.0.0.1:8765";
const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
const html = fs.readFileSync("index.html", "utf8")
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, "")
  .replace("</body>", String.raw`<script>
    (() => {
      db = JSON.parse(sessionStorage.getItem("artist-final-fixture") || "null") || structuredClone(AUAUSAVE_DATA.seed);
      db.artists.forEach(row => {
        row.id = canonicalArtistId(row.id);
        row.nameEN ||= row.name + " Full Name";
      });
      const artist = artistById("AT03");
      if (!sessionStorage.getItem("artist-final-fixture")) {
        artist.bio = "Original text stays in the record";
        const pair = artistById("AT01");
        pair.bio = "Original AUAUSAVE biography";
        pair.socialLinks = [{platform:"X",url:"https://x.com/pair",active:true,order:1}];
        artist.socialLinks = [
          {platform:"X",url:"https://x.com/example",active:true,order:1},
          {platform:"Weibo",url:"https://weibo.com/example",active:true,order:2},
          {platform:"TikTok",url:"https://tiktok.com/@example",active:true,order:3},
          {platform:"YouTube",url:"https://youtube.com/@example",active:false,order:4},
        ];
      }
      ensureHomePageSettings(); ensureLocalizationSettings(); ensureArtistPageBuilders();
      if (!sessionStorage.getItem("artist-final-fixture")) {
        const stored = db.siteSettings.artistPageBuilders.AT03;
        if (!stored.some(section => section.id === "diary")) stored.splice(2, 0,
          { id: "diary", label: "Diary", layout: "full", visible: true, locked: true });
        if (!localStorage.getItem("artist-layout-draft-v1:AT03")) {
          localStorage.setItem("artist-layout-draft-v1:AT03", JSON.stringify({ initial: JSON.stringify(stored), sections: stored }));
        }
      }
      db.siteSettings.personalProfiles.AT03.zodiac ||= "Gemini";
      window.finalFixture = { layoutWrites: 0, socialWrites: 0, fail: false };
      const store = value => sessionStorage.setItem("artist-final-fixture", JSON.stringify(value));
      window.auausaveDB = {
        client: {},
        session: async () => ({data:{session:{user:{}}}}),
        save: async value => { store(value); return value; },
        saveArtistPageBuilder: async (id, sections) => {
          if (finalFixture.fail) throw Error("Simulated publish failure");
          finalFixture.layoutWrites++;
          const next = structuredClone(db);
          next.siteSettings.artistPageBuilders[id] = structuredClone(sections);
          store(next);
          return structuredClone(sections);
        },
        saveArtistSocialLinks: async (id, links) => {
          if (finalFixture.fail) throw Error("Simulated socials failure");
          finalFixture.socialWrites++;
          const next = structuredClone(db);
          next.artists.find(artist => artist.id === id).socialLinks = structuredClone(links);
          store(next);
          return structuredClone(links);
        },
      };
      adminAuthenticated = true; adminDatabaseLoaded = true;
      requestAdminAccess = async () => admin();
      if (new URL(location.href).searchParams.get("tab") === "artists") {
        adminTab = "artists"; admin();
      } else router();
    })();
  </script></body>`);

const out = "outputs/artist-final";
fs.mkdirSync(out, { recursive: true });
try {
  for (const width of [390, 834, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 1020 } });
    const errors = [];
    page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
    await page.route(origin + "/**", route => {
      if (route.request().isNavigationRequest()) {
        return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
      }
      const filename = path.resolve("." + new URL(route.request().url()).pathname);
      return filename.startsWith(process.cwd() + path.sep) && fs.existsSync(filename) && fs.statSync(filename).isFile()
        ? route.fulfill({ path: filename }) : route.fulfill({ status: 404, body: "Fixture asset unavailable" });
    });
    await page.goto(origin + "/admin/?tab=artists&artist=AT03&view=blog");
    await page.locator("[data-artist-overview]").waitFor();
    assert.deepEqual(await page.locator(".ap-tabs a").evaluateAll(links => links.map(link => link.textContent.trim().replace(/\d+$/, ""))),
      ["Overview", "Personal profile", "Page layout", "Socials"]);
    assert.equal(await page.locator('[data-artist-overview] [name="bio"],[data-ap-bio-count]').count(), 0);
    const widthButton = (section, text) => page.locator(`[data-layout-section="${section}"]`).getByRole("button", { name: text, exact: true });
    await page.getByRole("link", { name: "Page layout", exact: true }).click();
    assert.equal(await page.locator('[data-layout-section="diary"]').count(), 0);
    assert.equal(await page.getByRole("heading", { name: "Page preview", exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Preview page", exact: true }).count(), 0);
    assert.equal(await page.locator("[data-layout-editor]").evaluate(editor =>
      editor.querySelector(".layout-list").clientWidth === editor.clientWidth), true);
    assert.equal(await page.locator(".layout-footer [role=status]").innerText(), "Published layout");
    await widthButton("events", "1/2").press("Enter");
    await widthButton("timeline", "1/2").click();
    assert.equal(await widthButton("events", "1/2").getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Move Awards up", exact: true }).press("Space");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Move Awards up");
    assert.equal(await page.evaluate(() => finalFixture.layoutWrites), 0);
    await page.reload();
    assert.equal(await widthButton("events", "1/2").getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Add section" }).click();
    const modal = page.getByRole("dialog", { name: "Add custom section" });
    await modal.locator('[name="label"]').fill("Fan project");
    await modal.locator('[name="body"]').fill("Thanks for supporting the project.");
    await modal.getByLabel("Link label", { exact: true }).fill("Support");
    await modal.getByLabel("Link URL", { exact: true }).fill("https://example.com/support");
    await modal.getByRole("button", { name: "บันทึก Section" }).click();
    const custom = page.locator(".layout-row").filter({ hasText: "Fan project" });
    await custom.getByRole("switch").click();
    await page.getByRole("switch", { name: "Show Timeline", exact: true }).click();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `${out}/layout-${width}.png`, fullPage: true });
    await page.evaluate(() => finalFixture.fail = true);
    await page.getByRole("button", { name: "Save & publish" }).click();
    await page.locator(".layout-footer [role=status]").getByText("Simulated publish failure").waitFor();
    assert.notEqual(await page.evaluate(() => artistBuilderSections("AT03").find(section => section.id === "timeline").visible), false);
    await page.evaluate(() => finalFixture.fail = false);
    await page.getByRole("button", { name: "Save & publish" }).click();
    await page.getByRole("button", { name: "Save & publish" }).isDisabled();
    await page.waitForFunction(() => finalFixture.layoutWrites === 1 && artistBuilderSections("AT03").find(section => section.id === "timeline").visible === false);
    await page.getByRole("link", { name: /^Socials/ }).click();
    const social = page.locator("[data-artist-socials]");
    await social.getByRole("button", { name: "Edit Weibo", exact: true }).click();
    await social.getByLabel("Profile link", { exact: true }).fill("https://weibo.com/updated");
    await social.getByRole("button", { name: "Done", exact: true }).click();
    await page.waitForFunction(() => finalFixture.socialWrites === 1);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: `${out}/socials-${width}.png`, fullPage: true });
    await page.goto(origin + "/savewrg");
    assert.equal(await page.getByRole("link", { name: "Diary", exact: true }).count(), 0);
    assert.equal(await page.getByRole("link", { name: "Journey", exact: true }).count(), 0);
    assert.deepEqual(await page.locator(".save-social-link").evaluateAll(links => links.map(link => link.dataset.platform)),
      ["X", "Weibo", "TikTok"]);
    assert.match(await page.locator('.save-social-link[data-platform="Weibo"]').getAttribute("href"), /updated/);
    assert.equal(await page.evaluate(() => artistById("AT03").bio), "Original text stays in the record");
    if (width === 1440) {
      await page.goto(origin + "/admin/?tab=artists&artist=AT03&view=layout");
      const custom = page.locator(".layout-row").filter({ hasText: "Fan project" });
      await custom.getByRole("switch").click();
      await custom.getByRole("button", { name: "1/3", exact: true }).click();
      await widthButton("personal", "2/3").click();
      await page.getByRole("button", { name: "Save & publish" }).click();
      await page.waitForFunction(() => finalFixture.layoutWrites === 1);
      await page.goto(origin + "/savewrg");
      const paired = page.locator(".artist-section-width-row").filter({
        has: page.locator('[data-artist-layout-section="personal"]'),
      });
      assert.equal(await paired.locator(".artist-custom-section").count(), 1);
      assert.equal(await paired.getByRole("link", { name: "Support", exact: true }).getAttribute("href"), "https://example.com/support");
      await page.goto(origin + "/auausave");
      await page.locator('.couple-profile .save-social-link').waitFor();
      assert.match(await page.locator(".couple-profile").innerText(), /Original AUAUSAVE biography/);
      await page.goto(origin + "/admin/?tab=artists");
      await page.getByRole("button", { name: /Add artist/ }).first().click();
      const form = page.locator("#modal form");
      assert.equal(await form.locator('[name="bio"]').count(), 0);
      for (const [key, value] of Object.entries({name:"NEW ACTOR",nameEN:"New Actor",realName:"นักแสดง",role:"Actor",initial:"NA"})) {
        await form.locator(`[name="${key}"]`).fill(value);
      }
      await form.locator('[type="submit"]').click();
      await page.getByRole("heading", { name: "NEW ACTOR", exact: true }).waitFor();
      assert.ok(await page.evaluate(() => db.artists.some(a => a.name === "NEW ACTOR" && !a.bio)));
    }
    assert.deepEqual(errors, []);
    console.log(`Page layout and Socials passed at ${width}px`);
    await page.close();
  }
} finally {
  await browser.close();
}
