/* Brand Partners page (/presenters). Data, dates and ordering helpers belong to app.js. */
(function () {
  "use strict";
  // Rows saved before the category existed, and any unknown value, stay with the ambassadors.
  const categories = [
    { id: "ambassador", name: "Ambassadors & Presenters" },
    { id: "collaboration", name: "Brand Collaboration" },
    { id: "trusted", name: "Trusted by" },
  ];
  // Headings come from the admin page. An empty heading falls back to the built-in name.
  categories.forEach((entry) =>
    Object.defineProperties(entry, {
      label: { enumerable: true, get: () => savedCopy(entry.id).title || entry.name },
      title: {
        enumerable: true,
        get: () => savedCopy(entry.id).title || entry.name.toUpperCase(),
      },
      description: { enumerable: true, get: () => savedCopy(entry.id).description || "" },
    }),
  );
  const CAROUSEL_FROM = 4;
  function savedCopy(id) {
    return pageText("presenters")?.sections?.[id] || {};
  }
  const categoryId = (item) =>
    ["collaboration", "trusted"].includes(item?.category) ? item.category : "ambassador";
  const inCategory = (items, id) => items.filter((item) => categoryId(item) === id);
  const esc = (value) => escapePageText(String(value ?? ""));
  const webUrl = (value) =>
    /^https?:\/\//i.test(String(value || "").trim()) ? String(value).trim() : "";

  function dateText(item) {
    const saved = db.siteSettings?.presenterDates?.[item.id] || {};
    const day = item.day || saved.day || "",
      month = Number(item.month || saved.month) || 0;
    const monthName = month
      ? new Intl.DateTimeFormat("en-US", { month: "long" }).format(new Date(2000, month - 1, 1))
      : "";
    return [monthName ? day : "", monthName, item.year].filter(Boolean).join(" ");
  }

  // Newest year first; within a year AuauSave, Auau, Save, then everyone else. Groups come from the data, so a new artist or year appears by itself.
  function groups(items) {
    const order = [
      "AT01",
      "AT02",
      "AT03",
      ...sortedArtists().map((artist) => canonicalArtistId(artist.id)),
    ];
    const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
    const ids = [...new Set(items.map((item) => canonicalArtistId(item.artistId)))].sort(
      (a, b) => rank(a) - rank(b),
    );
    return presenterYears(items).flatMap((year) =>
      ids
        .map((id) => ({
          name: id === "AT01" ? "#AUAUSAVE" : artistName(id),
          year,
          items: orderedPresentersForYear(
            items.filter((item) => canonicalArtistId(item.artistId) === id),
            year,
          ),
        }))
        .filter((group) => group.items.length),
    );
  }

  // The hero is a summary: "Brand Presenter - Body Oil" shows as "Brand Presenter" there.
  const shortRole = (role) => String(role || "").trim().split(/\s+[-–—]\s+/)[0];

  function card(item, heading = "h4", role = item.role) {
    const url = webUrl(item.url),
      tag = url ? "a" : "article";
    const poster = item.announcementImage
      ? `<img class="bp-poster" src="${esc(item.announcementImage)}" alt="${esc(item.brand)} poster">`
      : `<span class="bp-poster bp-poster-empty" aria-hidden="true">${esc(item.brand)}</span>`;
    const logo = item.logo
      ? `<img class="bp-logo" src="${esc(item.logo)}" alt="">`
      : `<span class="bp-logo bp-logo-text" aria-hidden="true">${esc(
          String(item.brand || "")
            .slice(0, 2)
            .toUpperCase(),
        )}</span>`;
    return `<${tag} class="bp-card is-${categoryId(item)}" title="${esc(item.brand)}"${url ? ` href="${esc(url)}" target="_blank" rel="noopener noreferrer"` : ""}>${poster}<span class="bp-card-body">${logo}${role ? `<span class="bp-badge">${esc(role)}</span>` : ""}<${heading} class="bp-name">${esc(item.brand)}</${heading}><span class="bp-date">${esc(dateText(item))}</span></span></${tag}>`;
  }

  const arrow = (direction) =>
    `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="${direction < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg>`;

  const heading = (entry) =>
    `<div class="bp-section-copy"><h2>${esc(entry.title)}</h2>${entry.description ? `<p>${esc(entry.description)}</p>` : ""}</div>`;

  function section(category) {
    const items = inCategory(db.presenters, category.id);
    if (!items.length) return "";
    const carousel = items.length >= CAROUSEL_FROM;
    const controls = carousel
      ? `<div class="bp-arrows"><button type="button" data-bp-scroll="-1" aria-label="Previous brands">${arrow(-1)}</button><button type="button" data-bp-scroll="1" aria-label="Next brands">${arrow(1)}</button></div>`
      : "";
    return `<section class="bp-section is-${category.id}" data-bp-section="${category.id}"><div class="container bp-section-head">${heading(category)}${controls}</div><div class="${carousel ? "bp-row" : "container bp-row is-static"}"${carousel ? ` tabindex="0" role="region" aria-label="${esc(category.label)}"` : ""}>${groups(
      items,
    )
      .map(
        (group) =>
          `<div class="bp-group"><h3 class="bp-group-title">${esc(group.name)}<span>${esc(group.year)}</span></h3><div class="bp-cards">${group.items.map((item) => card(item)).join("")}</div></div>`,
      )
      .join("")}</div></section>`;
  }

  function markup() {
    const content = pageText("presenters");
    // Newest three by date from every category.
    const latest = [...orderedPresenters()]
      .sort((a, b) => presenterDateValue(b) - presenterDateValue(a))
      .slice(0, 3);
    const jumps = categories
      .filter((category) => inCategory(db.presenters, category.id).length)
      .map(
        (category) =>
          `<button type="button" class="is-${category.id}" data-bp-jump="${category.id}">${esc(category.label)}</button>`,
      )
      .join("");
    return `<main class="bp-page"><section class="bp-hero"><div class="container bp-hero-grid"><div class="bp-hero-copy"><h1>${esc(content.title)}</h1>${content.description ? `<p>${esc(content.description)}</p>` : ""}<div class="bp-jumps">${jumps}</div></div>${latest.length ? `<div class="bp-latest"><h2>Latest partners</h2><div>${latest.map((item) => card(item, "h3", shortRole(item.role))).join("")}</div></div>` : ""}</div></section>${categories.map(section).join("") || '<div class="empty">ยังไม่มีข้อมูลพรีเซนเตอร์</div>'}</main>`;
  }

  function bind(root) {
    const behavior = () =>
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    root.querySelectorAll("[data-bp-jump]").forEach((button) => {
      button.addEventListener("click", () =>
        root
          .querySelector(`[data-bp-section="${button.dataset.bpJump}"]`)
          ?.scrollIntoView({ behavior: behavior(), block: "start" }),
      );
    });
    root.querySelectorAll(".bp-section").forEach((block) => {
      const row = block.querySelector(".bp-row"),
        buttons = [...block.querySelectorAll("[data-bp-scroll]")];
      const head = block.querySelector(".bp-section-head");
      const update = () => {
        // Cards start exactly under the heading, whatever width the site container has.
        const gutter = `${Math.max(0, head.getBoundingClientRect().left)}px`;
        if (row.style.getPropertyValue("--bp-gutter") !== gutter)
          row.style.setProperty("--bp-gutter", gutter);
        if (!buttons.length) return;
        const end = row.scrollWidth - row.clientWidth;
        buttons[0].disabled = row.scrollLeft <= 2;
        buttons[1].disabled = row.scrollLeft >= end - 2;
      };
      buttons.forEach((button) =>
        button.addEventListener("click", () => {
          const width = row.querySelector(".bp-card").getBoundingClientRect().width + 18;
          const step = Math.max(1, Math.floor((row.clientWidth * 0.8) / width)) * width;
          row.scrollBy({ left: Number(button.dataset.bpScroll) * step, behavior: behavior() });
        }),
      );
      row.addEventListener("scroll", update, { passive: true });
      if (window.ResizeObserver) new ResizeObserver(update).observe(row);
      update();
    });
  }

  function bindForm(form) {
    const category = form?.querySelector('[name="category"]');
    if (!category) return;
    const update = () => {
      const trusted = category.value === "trusted";
      ["role", "color"].forEach((name) => {
        const input = form.querySelector(`[name="${name}"]`);
        if (!input) return;
        input.disabled = trusted;
        input.closest(".field").style.display = trusted ? "none" : "";
      });
    };
    category.addEventListener("change", update);
    update();
  }

  /* Admin: heading and description of each section. */
  function adminSections() {
    return `<div class="bp-admin-sections"><h3>หัวข้อแต่ละ section</h3><ul>${categories
      .map(
        (entry) =>
          `<li><i class="is-${entry.id}" aria-hidden="true"></i><div><b>${esc(entry.title)}</b><p${entry.description ? "" : ' class="is-empty"'}>${esc(entry.description || "ยังไม่มีคำอธิบาย")}</p></div><button type="button" class="btn outline" onclick="BrandPartners.editSection('${entry.id}')" aria-label="แก้ไข ${esc(entry.title)}">แก้ไข</button></li>`,
      )
      .join("")}</ul></div>`;
  }

  function editSection(id) {
    const entry = categories.find((item) => item.id === id);
    if (!entry) return;
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div class="modal-backdrop" id="modal"><div class="modal"><div class="modal-head"><h2>แก้ไข ${esc(entry.title)}</h2><button class="close" onclick="closeModal()" aria-label="ปิด">×</button></div><form onsubmit="BrandPartners.saveSection(event,'${id}')"><div class="form-grid"><div class="field full"><label for="bp-section-title">หัวข้อ</label><input id="bp-section-title" name="title" maxlength="80" required value="${esc(entry.title)}"></div><div class="field full"><label for="bp-section-description">คำอธิบาย (ไม่บังคับ)</label><textarea id="bp-section-description" name="description" rows="3" maxlength="300">${esc(entry.description)}</textarea><small class="form-help">แสดงเป็นตัวเล็กใต้หัวข้อในหน้าบ้าน เว้นว่างไว้ถ้าไม่ต้องการแสดง</small></div></div><div class="form-actions"><button type="button" class="btn outline" onclick="closeModal()">ยกเลิก</button><button class="btn" type="submit">บันทึกข้อความ</button></div></form></div></div>`,
    );
  }

  function saveSection(event, id) {
    event.preventDefault();
    const entry = categories.find((item) => item.id === id),
      form = new FormData(event.currentTarget),
      title = String(form.get("title") || "").trim(),
      current = pageText("presenters");
    return persistPageCopy(event.currentTarget, "presenters", {
      ...current,
      sections: {
        ...current.sections,
        [id]: {
          // An untouched default stays a default, so the hero button keeps its normal casing.
          title: title === entry.name.toUpperCase() ? "" : title,
          description: String(form.get("description") || "").trim(),
        },
      },
    });
  }

  window.BrandPartners = {
    categories,
    bindForm,
    adminSections,
    editSection,
    saveSection,
    categoryId,
    inCategory,
    label: (item) => categories.find((category) => category.id === categoryId(item)).label,
    groups,
    markup,
    bind,
  };
})();
