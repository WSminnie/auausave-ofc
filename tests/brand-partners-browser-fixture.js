// Preview data and an in-memory adapter: never connect this fixture to production.
db = structuredClone(window.AUAUSAVE_DATA.seed);
db.siteSettings = {};
db.artists.push({ id: "AT99", name: "FIXTURE ARTIST", nickname: "FIXTURE ARTIST" });
const fixturePoster = (brand, color) => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500"><rect width="400" height="500" fill="${color}"/><circle cx="200" cy="180" r="95" fill="white" opacity=".3"/><text x="200" y="340" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#1b1114">${brand}</text></svg>`,
);
const fixturePartner = (id, brand, artistId, year, month, category = "ambassador") => ({
  id, brand, artistId, year, month, day: "15", category, role: "Brand Partner",
  announcementImage: fixturePoster(brand, category === "collaboration" ? "#a9d2e8" : "#ff8a75"),
  logo: "", url: "https://example.test/" + id,
});
db.presenters = [
  fixturePartner("a1", "Partner One", "AT01", "2026", "11"),
  fixturePartner("c1", "Oriental Princess", "AT01", "2026", "10", "collaboration"),
  fixturePartner("a2", "Partner Two", "AT01", "2026", "09"),
  fixturePartner("c2", "SENKA", "AT01", "2026", "12", "collaboration"),
  fixturePartner("a3", "Partner Three", "AT01", "2026", "08"),
  fixturePartner("c3", "HONAH LEE", "AT01", "2026", "07", "collaboration"),
  fixturePartner("a4", "Earlier Partner", "duo", "2025", "06"),
  fixturePartner("a5", "Auau Partner", "AT02", "2027", "05"),
  fixturePartner("a6", "Save Partner", "AT03", "2026", "04"),
  fixturePartner("a7", "Future Partner", "AT99", "2028", "03"),
];
// Include legacy rows and deliberately interleave categories in the saved admin order.
delete db.presenters[0].category;
ensureHomePageSettings();
ensureLocalizationSettings();
db.siteSettings.presenterOrderByYear["2026"] = ["a3", "c3", "a1", "c1", "a2", "c2", "a6"];
window.fixtureSaves = [];
window.fixtureCategoryReady = true;
window.auausaveDB = {
  session: async () => ({ data: { session: { user: { email: "preview@example.test" } } } }),
  isAdmin: async () => ({ data: true, error: null }),
  presenterCategoryReady: () => window.fixtureCategoryReady,
  save: async (data) => { window.fixtureSaves.push(structuredClone(data)); return data; },
};
adminAuthenticated = true;
adminDatabaseLoaded = true;
currentAdminEmail = "preview@example.test";
adminDatabaseStatus = AdminChromeText.status.saved;
adminTab = "presenters";
requestAdminAccess = async () => admin();
window.renderBrandPartnersFixture = (view = "presenters") => {
  closeModal();
  if (view === "admin") admin();
  else if (view === "home") home();
  else presenterPage();
  document.documentElement.classList.remove("initial-route-loading");
};
window.renderBrandPartnersFixture(new URLSearchParams(location.search).get("view") || "presenters");
