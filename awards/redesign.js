/* Public Awards page (/awards). Data, dates and section helpers belong to app.js. */
(function () {
  "use strict";
  const ALL = "all",
    GENERAL = "general",
    LIMIT = 8;
  let main = "",
    sub = ALL,
    expanded = false;

  const esc = (value) => escapePageText(String(value ?? "").trim());
  const webUrl = (value) =>
    /^https?:\/\//i.test(String(value || "").trim()) ? String(value).trim() : "";
  // Browsers may split these Thai words between two lines.
  const keepWords = (html) =>
    html.replace(/ซีรีส์วาย|ซีรีส์|ดาวรุ่งแห่งปี/g, '<span class="aw-keep">$&</span>');
  const tone = (section) =>
    ["auausave", "auau", "save"].includes(section?.slug) ? `is-${section.slug}` : "is-other";

  const sorted = (items) =>
    [...items].sort(
      (a, b) =>
        awardDateValue(b) - awardDateValue(a) ||
        (Number(a.displayOrder) || 999999) - (Number(b.displayOrder) || 999999) ||
        String(a.title || "").localeCompare(String(b.title || "")),
    );
  // An award appears in every section picked for it in the admin.
  const inSection = (mainId, subId = ALL) =>
    db.awards.filter((item) => awardHasPlacement(item, mainId, subId));
  const isGroupAward = (item) =>
    awardPlacements(item).some(
      (placement) => awardSectionById(placement.subsectionId)?.slug === "dexx",
    );

  // One newest award per section. Shared awards count for AUAUSAVE only and group awards
  // are left out, so the AUAU and SAVE cards always show their own award.
  function latest(mains) {
    const pair = mains.find((section) => section.slug === "auausave");
    return mains.slice(0, 3).flatMap((section) => {
      const own = inSection(section.id).filter(
        (item) =>
          section === pair ||
          (!isGroupAward(item) && !(pair && awardHasPlacement(item, pair.id, ALL))),
      );
      const [item] = sorted(own);
      return item ? [{ section, item }] : [];
    });
  }

  // The group name and the year already have their own place on the card.
  function shortTitle(item) {
    const year = String(item.year || "").trim();
    const title = String(item.title || "")
      .trim()
      .replace(/^DEXX\s*·\s*/i, "");
    return (year && title.endsWith(` ${year}`) ? title.slice(0, -year.length) : title).trim();
  }
  function details(item) {
    const org = String(item.org || "").trim();
    return [
      isGroupAward(item) ? "DEXX" : "",
      org.toLowerCase() === String(item.title || "").trim().toLowerCase() ? "" : org,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  function card(item, { heading = "h3", section = null } = {}) {
    const url = webUrl(item.source),
      tag = url ? "a" : "article",
      image = awardImage(item),
      subtitle = String(item.subtitle || "").trim(),
      detail = details(item);
    const poster = image
      ? `<img class="aw-poster" src="${esc(image)}" alt="${esc(item.title)}">`
      : `<span class="aw-poster aw-poster-empty" aria-hidden="true">${esc(shortTitle(item))}</span>`;
    const text = section
      ? `<span class="aw-tag ${tone(section)}">${esc(section.name)}</span>`
      : "";
    const more = section
      ? ""
      : `${subtitle ? `<span class="aw-subtitle">${keepWords(esc(subtitle))}</span>` : ""}${detail ? `<span class="aw-detail">${esc(detail)}</span>` : ""}`;
    return `<${tag} class="aw-card" data-award-id="${esc(item.id)}"${url ? ` href="${esc(url)}" target="_blank" rel="noopener noreferrer"` : ""}>${poster}<span class="aw-card-body">${text}<${heading} class="aw-name">${keepWords(esc(shortTitle(item)))}</${heading}>${more}<time class="aw-date">${esc(awardDisplayDate(item, "short"))}</time></span></${tag}>`;
  }

  function browser() {
    const mains = awardMainSections(true);
    if (main !== ALL && !mains.some((section) => section.id === main))
      main = (mains.find((section) => section.slug === "auausave") || mains[0])?.id || ALL;
    const current = mains.find((section) => section.id === main);
    const subs = current ? awardSubsections(current.id, true) : [];
    // Awards without a subsection get a button of their own, named after the section.
    const tabs = subs.length
      ? [
          { id: ALL, name: "ALL" },
          ...(inSection(current.id, "").length ? [{ id: GENERAL, name: current.name }] : []),
          ...subs,
        ]
      : [];
    if (!tabs.some((tab) => tab.id === sub)) sub = ALL;

    const items = sorted(
      current
        ? inSection(current.id, sub === GENERAL ? "" : sub)
        : db.awards.filter((item) => mains.some((section) => awardHasPlacement(item, section.id, ALL))),
    );
    const shown = expanded ? items : items.slice(0, LIMIT);
    const title = !current
      ? "ALL AWARDS"
      : sub === ALL
        ? current.name
        : tabs.find((tab) => tab.id === sub).name;
    const filter = (section) =>
      `<button type="button" class="${section.id === ALL ? "is-all" : tone(section)}" data-aw-main="${esc(section.id)}" aria-pressed="${section.id === main}">${esc(section.name)}</button>`;
    return `<div class="aw-head"><h2>${esc(title)}</h2><div class="aw-filters" role="group" aria-label="Filter awards">${[...mains, { id: ALL, name: "ALL" }].map(filter).join("")}</div></div>${
      tabs.length
        ? `<div class="aw-subfilters" role="group" aria-label="Filter ${esc(current.name)} awards">${tabs.map((tab) => `<button type="button" data-aw-sub="${esc(tab.id)}" aria-pressed="${tab.id === sub}">${esc(tab.name)}</button>`).join("")}</div>`
        : ""
    }${
      items.length
        ? `<div class="aw-grid${items.length < 3 ? " is-few" : ""}">${shown.map((item) => card(item)).join("")}</div>`
        : '<div class="empty">ยังไม่มีข้อมูลรางวัลใน Section นี้</div>'
    }${
      items.length > LIMIT
        ? `<button type="button" class="aw-more" data-aw-more aria-expanded="${expanded}">${expanded ? "Show less" : `View all ${items.length} awards`}</button>`
        : ""
    }`;
  }

  function markup() {
    main = "";
    sub = ALL;
    expanded = false;
    const content = pageText("awards"),
      mains = awardMainSections(true),
      newest = latest(mains);
    const jumps = mains
      .map(
        (section) =>
          `<button type="button" class="${tone(section)}" data-aw-jump="${esc(section.id)}">${esc(section.name)}</button>`,
      )
      .join("");
    return `<main class="aw-page"><section class="aw-hero"><div class="container aw-hero-grid"><div class="aw-hero-copy"><h1>${esc(content.title)}</h1>${content.description ? `<p>${esc(content.description)}</p>` : ""}<div class="aw-jumps">${jumps}</div></div>${newest.length ? `<div class="aw-latest"><h2>Latest awards</h2><div>${newest.map(({ section, item }) => card(item, { section })).join("")}</div></div>` : ""}</div></section><section class="aw-browser"><div class="container" data-award-browser>${browser()}</div></section></main>`;
  }

  function bind(root) {
    const host = root.querySelector("[data-award-browser]");
    const render = (focus) => {
      host.innerHTML = deferContentImages(browser());
      if (focus) host.querySelector(focus)?.focus({ preventScroll: true });
    };
    const scrollToList = () =>
      host.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    const pick = (id) => {
      main = id;
      sub = ALL;
      expanded = false;
    };
    root.querySelectorAll("[data-aw-jump]").forEach((button) =>
      button.addEventListener("click", () => {
        pick(button.dataset.awJump);
        render();
        scrollToList();
      }),
    );
    host.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if ("awMain" in button.dataset) {
        pick(button.dataset.awMain);
        render(`[data-aw-main="${CSS.escape(main)}"]`);
      } else if ("awSub" in button.dataset) {
        sub = button.dataset.awSub;
        expanded = false;
        render(`[data-aw-sub="${CSS.escape(sub)}"]`);
      } else if ("awMore" in button.dataset) {
        expanded = !expanded;
        render("[data-aw-more]");
        if (!expanded) scrollToList();
      }
    });
  }

  window.AwardsPage = { markup, bind };
})();
