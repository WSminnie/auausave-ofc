import { createRequire } from "node:module";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const origin = "http://127.0.0.1:8896";
const output = "outputs/award-subtitle";
const baseline = process.env.AWARD_SUBTITLE_BASELINE === "1";
// Measured on the original Awards page at the same viewport widths.
const originalSizes = new Map([
  [320, ["124.5px", "186.75px"]],
  [390, ["159.5px", "239.25px"]],
  [600, ["264.5px", "396.75px"]],
  [760, ["330px", "495px"]],
  [834, ["367px", "550.5px"]],
  [1440, ["370.656px", "555.984px"]],
]);
const previous = new Map([
  ["/app.js", "tmp/award-subtitle-before-app.js"],
  ["/styles.css", "tmp/award-subtitle-before-styles.css"],
  ["/archive.css", "tmp/award-subtitle-before-archive.css"],
]);
const fixture = fs.readFileSync(baseline ? "tmp/award-subtitle-before-index.html" : "index.html", "utf8")
  .replace(/<script src="(?:https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase[^"]*|supabase-[^"]*)"[^>]*><\/script>/g, "")
  .replace("</body>", "<script>(" + seed.toString() + ")()</script></body>");
const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
fs.mkdirSync(output, { recursive: true });

function seed() {
  const stored = sessionStorage.getItem("award-subtitle-db");
  db = stored ? JSON.parse(stored) : structuredClone(AUAUSAVE_DATA.seed);
  if (!stored) {
    db.awards = ["New award", "Existing award", "รางวัลนักแสดงซีรีส์วายดาวรุ่งแห่งปี"].map((title, index) => ({
      id: "test-award-" + index,
      artistId: "duo",
      mainSectionId: "award-section-auausave",
      displayOrder: index + 1,
      title,
      org: index ? "The Viral Hits Love Moment Awards 2026" : "Best Artist Award 2026",
      day: "28",
      month: "11",
      year: "2026",
      source: "https://example.com/award",
      image: "/assets/pwa/icon-512.png",
    }));
  }
  ensureAwardSections();
  ensureHomePageSettings();
  ensureLocalizationSettings();
  window.auausaveDB = {
    session: async () => ({ data: { session: { user: { email: "fixture@example.test" } } } }),
    save: async snapshot => {
      sessionStorage.setItem("award-subtitle-db", JSON.stringify(snapshot));
      return snapshot;
    },
    upsertAwardSectionAssignments: async rows => rows,
  };
  if (location.pathname.startsWith("/admin")) {
    adminAuthenticated = true;
    adminDatabaseLoaded = true;
    requestAdminAccess = async () => admin();
    adminTab = "awards";
    admin();
  } else router();
}

const imageMetrics = node => {
  const css = getComputedStyle(node);
  return Object.fromEntries(
    ["width", "height", "aspectRatio", "objectFit", "objectPosition", "borderRadius"].map(key => [key, css[key]])
  );
};

const footerMetrics = card => {
  const action = card.querySelector(".award-list-footer .source-link");
  const label = document.createRange();
  label.selectNodeContents(action);
  const text = label.getBoundingClientRect();
  return {
    actionHeight: action.getBoundingClientRect().height,
    labelTop: text.top,
    metaGap: text.top - card.querySelector(".award-list-meta").getBoundingClientRect().bottom,
    bottomGap: card.getBoundingClientRect().bottom - text.bottom,
  };
};

async function openPage(width) {
  const page = await browser.newPage({
    viewport: { width, height: 1000 },
    hasTouch: width === 390,
    serviceWorkers: "block",
  });
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (request.isNavigationRequest()) return route.fulfill({ contentType: "text/html; charset=utf-8", body: fixture });
    const old = baseline && previous.get(url.pathname);
    if (old) return route.fulfill({ path: old, contentType: url.pathname.endsWith(".css") ? "text/css" : "text/javascript" });
    const asset = path.resolve("." + decodeURIComponent(url.pathname));
    return asset.startsWith(process.cwd() + path.sep) && fs.existsSync(asset) && fs.statSync(asset).isFile()
      ? route.fulfill({ path: asset }) : route.fulfill({ status: 404 });
  });
  return page;
}

function compareImages(current, prior) {
  for (const key of ["width", "height"]) {
    assert.ok(Math.abs(parseFloat(current[key]) - parseFloat(prior[key])) < 0.04, key + ": " + current[key] + " vs " + prior[key]);
  }
  for (const key of ["aspectRatio", "objectFit", "objectPosition", "borderRadius"]) assert.equal(current[key], prior[key], key);
}

try {
  const measurements = {};
  for (const [width, [originalWidth, originalHeight]] of originalSizes) {
    const originalImage = {
      width: originalWidth,
      height: originalHeight,
      aspectRatio: "2 / 3",
      objectFit: "cover",
      objectPosition: "50% 50%",
      borderRadius: "12px",
    };
    const page = await openPage(width);
    const exceptions = [];
    page.on("pageerror", error => exceptions.push(error.message));
    const openAwards = () => page.goto(origin + "/awards");
    await openAwards();
    const cards = page.locator("[data-award-browser] .award");
    const card = cards.filter({ has: page.getByRole("heading", { name: "New award", exact: true }) });
    const image = card.locator("img.award-image");
    await image.evaluate(node => node.decode());
    const initial = await image.evaluate(imageMetrics);
    measurements[width] = { card: initial };
    if (!baseline) {
      if (width <= 760) {
        const boxes = await cards.evaluateAll(nodes => nodes.map(node => ({
          x: node.offsetLeft,
          top: node.offsetTop,
          width: node.getBoundingClientRect().width,
        })));
        assert.equal(boxes.length, 3);
        assert.ok(boxes[0].x < boxes[1].x && boxes[1].x < boxes[2].x);
        assert.ok(boxes.every(box => box.top === boxes[0].top));
        assert.ok(Math.abs(parseFloat(initial.width) - boxes[0].width) < 0.04);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await page.goto(origin + "/presenters");
        const presenterWidth = await page.locator(".presenter-group .presenter-card").first().evaluate(node => node.getBoundingClientRect().width);
        assert.ok(Math.abs(boxes[0].width - presenterWidth) < 0.04, `${boxes[0].width}px vs ${presenterWidth}px at ${width}px`);
        await openAwards();
      } else compareImages(initial, originalImage);
      for (const key of ["aspectRatio", "objectFit", "objectPosition", "borderRadius"]) assert.equal(initial[key], originalImage[key], key);
      assert.equal(await card.locator(".award-subtitle").count(), 0);
      assert.equal(await card.getByRole("link", { name: "View Details", exact: true }).getAttribute("href"), "https://example.com/award");
    }

    if (!baseline && [390, 1440].includes(width)) {
      const issue = "  ซีรีส์เรื่อง Mr. Fanboy Series (รักสุดใจนายแฟนบอย) ตัวอย่างสำหรับตรวจข้อความหลายบรรทัด <b>ตัวอักษร</b>  ";
      const openEditor = async () => {
        await page.goto(origin + "/admin/?tab=awards");
        await page.getByRole("tab", { name: "ข้อมูลทั้งหมด", exact: true }).click();
        await page.getByRole("button", { name: "แก้ไข New award", exact: true }).click();
      };
      const modal = page.locator("#modal");
      const save = async () => {
        await modal.locator('button[type="submit"]').press("Enter");
        await modal.waitFor({ state: "hidden" });
        await page.waitForFunction(() => !!sessionStorage.getItem("award-subtitle-db"));
      };
      await openEditor();
      const subtitle = modal.getByRole("textbox", { name: "บรรทัดที่สอง (ไม่บังคับ)" });
      assert.equal(await subtitle.getAttribute("maxlength"), "120");
      await subtitle.fill(issue);
      assert.equal(await modal.locator("[data-award-preview=subtitle]").textContent(), issue.trim());
      assert.equal(await modal.locator("[data-award-preview=subtitle] b").count(), 0);
      assert.equal(await modal.locator("[data-award-subtitle-count]").textContent(), issue.length + "/120");
      const previewImage = await modal.locator("#uploadPreview_image img").evaluate(imageMetrics);
      assert.equal(previewImage.width, "96px");
      assert.equal(previewImage.height, "144px");
      assert.equal(await modal.locator("#uploadPreview_image").evaluate(node => getComputedStyle(node).aspectRatio), initial.aspectRatio);
      assert.equal(previewImage.objectFit, initial.objectFit);
      assert.equal(previewImage.objectPosition, initial.objectPosition);
      await page.screenshot({ path: output + "/admin-" + width + ".png" });
      await save();
      await openAwards();
      assert.equal(await card.locator(".award-subtitle").textContent(), issue.trim());
      assert.equal(await card.locator(".award-subtitle").evaluate(node => getComputedStyle(node).webkitLineClamp), "2");
      await image.evaluate(node => node.decode());
      compareImages(await image.evaluate(imageMetrics), initial);
      const footers = await Promise.all((await cards.all()).map(entry => entry.evaluate(footerMetrics)));
      measurements[width].footers = footers;
      for (const footer of footers) {
        assert.ok(footer.actionHeight >= (width === 390 ? 44 : 24), JSON.stringify(footer));
        assert.ok(footer.metaGap >= 4 && footer.metaGap <= 17, JSON.stringify(footer));
        assert.ok(footer.bottomGap >= 10 && footer.bottomGap <= 26, JSON.stringify(footer));
      }
      assert.ok(footers.every(footer => footer.labelTop === footers[0].labelTop));
      assert.ok(footers.every(footer => footer.bottomGap === footers[0].bottomGap));
      if (width === 1440) {
        await page.goto(origin + "/admin/?tab=awards");
        await page.getByRole("button", { name: "+ เพิ่มข้อมูล", exact: true }).click();
        await modal.getByRole("textbox", { name: /ชื่อรางวัล \(บรรทัดแรก\)/ }).fill("  Another award  ");
        await subtitle.fill("  New subtitle  ");
        await modal.locator('[name="org"]').fill("  Fixture Organization  ");
        await modal.locator('[name="adminDate"]').fill("2026-12-06");
        await modal.locator('[name="artistChoice"]').first().press("Space");
        await modal.locator('[name="mainSectionId"]').selectOption("award-section-auausave");
        assert.equal(await modal.locator('[data-award-preview="org"]').textContent(), "Fixture Organization");
        await save();
        await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("award-subtitle-db")).awards.some(item => item.title === "Another award" && item.subtitle === "New subtitle" && item.org === "Fixture Organization"));
        await openAwards();
        const newCard = cards.filter({ has: page.getByRole("heading", { name: "Another award", exact: true }) });
        assert.equal(await newCard.locator(".award-subtitle").textContent(), "New subtitle");
      }
      await page.screenshot({ path: output + "/public-" + width + ".png", fullPage: true });
      const clickedImage = await image.evaluate(imageMetrics);
      await card.getByRole("button", { name: "View Details", exact: true }).click();
      assert.equal(await modal.locator(".award-subtitle").textContent(), issue.trim());
      assert.equal(await modal.locator(".award-subtitle").evaluate(node => getComputedStyle(node).webkitLineClamp), "none");
      const detailImage = modal.locator(".award-image");
      await detailImage.evaluate(node => node.decode());
      measurements[width].details = await detailImage.evaluate(imageMetrics);
      if (width <= 760) compareImages(measurements[width].details, originalImage);
      else assert.deepEqual(measurements[width].details, clickedImage);
      assert.equal(await modal.getByRole("link", { name: "View Source" }).getAttribute("href"), "https://example.com/award");
      await page.keyboard.press("Escape");
      await modal.waitFor({ state: "hidden" });
      await openEditor();
      assert.equal(await subtitle.inputValue(), issue.trim());
      await subtitle.fill("  ");
      await save();
      await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("award-subtitle-db")).awards.find(item => item.id === "test-award-0").subtitle === null);
      await openAwards();
      assert.equal(await card.locator(".award-subtitle").count(), 0);
      compareImages(await image.evaluate(imageMetrics), initial);
    }
    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ width, ...measurements[width] }));
    await page.close();
  }
  fs.writeFileSync(output + (baseline ? "/before-image-metrics.json" : "/after-image-metrics.json"), JSON.stringify(measurements, null, 2) + "\n");
} finally {
  await browser.close();
}
