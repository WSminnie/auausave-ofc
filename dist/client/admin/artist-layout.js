/* Page layout drafts and the layout of saved artist sections. */
(function (root) {
  const widths = [["100", "Full", 12], ["67", "2/3", 8], ["50", "1/2", 6], ["33", "1/3", 4]];
  const tabKeys = { personal: "profile", events: "schedule", timeline: "journey", awards: "awards" };
  const span = section => widths.find(([width]) => width === String(section.width))?.[2] || 12;
  const configured = sections => sections.some(section => section.id === "hero" && section.width);

  function rows(sections) {
    const result = [];
    for (let index = 0; index < sections.length; index++) {
      const first = sections[index], next = sections[index + 1];
      if (first.visible !== false && next?.visible !== false && next &&
          span(first) < 12 && span(first) + span(next) === 12) {
        result.push([first, next]);
        index++;
      } else result.push([first]);
    }
    return result;
  }

  function orderTabs(keys, sections) {
    if (!configured(sections)) return keys;
    const defined = sections.map(section => tabKeys[section.id]).filter(key => keys.includes(key));
    return [...new Set([...defined, ...keys])];
  }

  const shared = { rows, span, configured, orderTabs };
  if (typeof module !== "undefined" && module.exports) module.exports = shared;
  if (!root.document) return;

  const escape = root.ArtistProfile.escape;
  const arg = value => escape(JSON.stringify(value));
  const drafts = new Map();
  let dragged = null;

  function storageKey(id) { return "artist-layout-draft-v1:" + id; }

  function state(artist) {
    if (drafts.has(artist.id)) return drafts.get(artist.id);
    const sections = structuredClone(artistBuilderSections(artist.id));
    const initial = JSON.stringify(sections);
    let stored, storedInitial;
    try {
      stored = JSON.parse(localStorage.getItem(storageKey(artist.id)));
      const baseline = JSON.parse(stored?.initial || "null");
      if (Array.isArray(baseline)) storedInitial = JSON.stringify(activeArtistBuilderSections(baseline));
    } catch {}
    const draft = {
      sections: Array.isArray(stored?.sections) ? activeArtistBuilderSections(stored.sections) : sections,
      initial,
      conflict: Boolean(storedInitial && storedInitial !== initial),
      busy: false, message: "",
    };
    drafts.set(artist.id, draft);
    return draft;
  }

  function dirty(draft) { return JSON.stringify(draft.sections) !== draft.initial; }

  function remember(id, draft) {
    try {
      if (dirty(draft)) localStorage.setItem(storageKey(id), JSON.stringify({
        sections: draft.sections, initial: draft.initial,
      }));
      else localStorage.removeItem(storageKey(id));
    } catch {
      draft.message = "Draft is open in this tab. Device storage is unavailable.";
    }
  }

  function switchMarkup(id, section, disabled) {
    return `<button type="button" class="ap-switch" role="switch" aria-checked="${section.visible !== false}" aria-label="Show ${escape(section.label)}" data-ap-focus="${escape(section.id)}-visibility" onclick="ArtistLayout.toggle(${arg(id)},${arg(section.id)})" ${disabled ? "disabled" : ""}><span></span></button>`;
  }

  const gear = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-5 0v6"/></svg>';
  const targetTab = { hero: "data", personal: "personal" };

  function row(artist, section, index, draft) {
    const id = arg(artist.id), sectionId = arg(section.id);
    const visible = section.visible !== false;
    const label = section.label;
    const detail = section.custom ? [
      section.image ? "Photo" : "", section.body ? "Text" : "",
      artistSectionLinks(section).length ? artistSectionLinks(section).length + " link buttons" : "",
    ].filter(Boolean).join(" · ") : ({
      hero: "Name, photo and socials",
      personal: "Hidden automatically when the profile has no visible fields",
    })[section.id];
    return `<li class="ap-card layout-row${visible ? "" : " is-hidden"}" data-layout-section="${escape(section.id)}"
      ondragover="ArtistLayout.dragOver(event)" ondragleave="ArtistLayout.dragLeave(event)" ondrop="ArtistLayout.drop(event,${id},${index})">
      <div class="layout-reorder">
        <span aria-hidden="true" class="layout-grip" draggable="${!draft.busy}" ondragstart="ArtistLayout.dragStart(event,${id},${sectionId})" ondragend="ArtistLayout.dragEnd()">⠿</span>
        ${[-1, 1].map(direction => {
          const disabled = draft.busy || index + direction < 0 || index + direction >= draft.sections.length;
          return `<button type="button" aria-disabled="${disabled}" aria-label="Move ${escape(label)} ${direction < 0 ? "up" : "down"}" data-ap-focus="${escape(section.id)}-${direction}" onclick="ArtistLayout.move(${id},${sectionId},${index + direction})">${direction < 0 ? "↑" : "↓"}</button>`;
        }).join("")}
      </div>
      <div class="layout-row-copy">${section.image ? `<img src="${escape(section.image)}" alt="">` : ""}<div>
        <small>${String(index + 1).padStart(2, "0")} · ${section.custom ? "CUSTOM" : "SYSTEM"}</small>
        <h3>${escape(label)}</h3>${detail ? `<p>${escape(detail)}</p>` : ""}</div>
      </div>
      <div class="layout-widths" role="group" aria-label="Width for ${escape(label)}">${widths.map(([value, name]) =>
        `<button type="button" aria-pressed="${span(section) === span({ width: value })}" data-ap-focus="${escape(section.id)}-width-${value}" onclick="ArtistLayout.width(${id},${sectionId},'${value}')" ${draft.busy ? "disabled" : ""}>${name}</button>`).join("")}</div>
      <div class="layout-shown"><span>${visible ? "Shown" : "Hidden"}</span>${switchMarkup(artist.id, section, draft.busy)}</div>
      <div class="layout-actions">
        ${section.custom
          ? `<button type="button" class="btn outline" data-ap-focus="${escape(section.id)}-edit" onclick="ArtistLayout.edit(${id},${sectionId})" ${draft.busy ? "disabled" : ""}>Edit</button><button type="button" class="btn outline layout-icon" aria-label="Delete ${escape(label)}" onclick="ArtistLayout.remove(${id},${sectionId})" ${draft.busy ? "disabled" : ""}>×</button>`
          : targetTab[section.id]
            ? `<button type="button" class="btn outline layout-icon" aria-label="Settings for ${escape(label)}" onclick="openArtistManager(${id},'${targetTab[section.id]}')" ${draft.busy ? "disabled" : ""}>${gear}</button>`
            : ""}
      </div>
    </li>`;
  }

  function render(artist) {
    const draft = state(artist), id = arg(artist.id);
    const message = draft.message || (draft.conflict ? "The published layout changed while this draft was open. Review it before publishing."
      : dirty(draft) ? "Draft saved on this device · not live yet" : "Published layout");
    return `<div class="layout-editor" data-layout-editor>
      <header class="layout-toolbar"><div><h2>Artist page layout</h2><p>Drag or use the arrows to reorder. Choose widths and visibility for ${escape(artist.name)}.</p></div>
      <button type="button" class="btn" data-ap-focus="layout-add" onclick="ArtistLayout.edit(${id})" ${draft.busy ? "disabled" : ""}>＋ Add section</button></header>
      <ol class="layout-list">${draft.sections.map((section, index) => row(artist, section, index, draft)).join("")}</ol>
      <footer class="ap-card layout-footer">
        <span role="status">${escape(draft.busy ? "Publishing…" : message)}</span>
        <div><button type="button" class="btn outline" onclick="ArtistLayout.discard(${id})" ${!dirty(draft) || draft.busy ? "disabled" : ""}>Discard</button>
        <button type="button" class="btn" onclick="ArtistLayout.publish(${id})" ${!dirty(draft) || draft.busy ? "disabled" : ""}>Save &amp; publish</button></div>
      </footer>
    </div>`;
  }

  function refresh(id) {
    if (artistManagerArtistId === id && artistManagerTab === "layout" && adminTab === "artists") artistDetailAdmin();
  }

  function editDraft(id, update) {
    const artist = artistById(id);
    if (!artist) return;
    const draft = state(artist);
    if (draft.busy) return;
    if (update(draft.sections) === false) return;
    draft.message = "";
    remember(id, draft);
    refresh(id);
  }

  function isExternalLink(value) {
    try {
      const { protocol, username, password } = new URL(value);
      return (protocol === "https:" || protocol === "http:") && !username && !password;
    } catch {
      return false;
    }
  }

  const api = {
    ...shared, render,
    toggle(id, sectionId) {
      editDraft(id, sections => {
        const section = sections.find(item => item.id === sectionId);
        if (section) section.visible = section.visible === false;
      });
    },
    width(id, sectionId, width) {
      editDraft(id, sections => {
        const section = sections.find(item => item.id === sectionId);
        if (section && span(section) !== span({ width })) section.width = width;
        else return false;
      });
    },
    move(id, sectionId, target) {
      editDraft(id, sections => {
        const index = sections.findIndex(section => section.id === sectionId);
        if (index < 0 || target < 0 || target >= sections.length || target === index) return false;
        sections.splice(target, 0, sections.splice(index, 1)[0]);
      });
    },
    dragStart(event, id, sectionId) {
      if (state(artistById(id)).busy) { event.preventDefault(); return; }
      dragged = { id, sectionId };
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", sectionId);
      event.currentTarget.closest("li").classList.add("is-dragging");
    },
    dragOver(event) {
      if (!dragged || dragged.id !== artistManagerArtistId) return;
      event.preventDefault();
      event.currentTarget.classList.add("is-drop-target");
    },
    dragLeave(event) {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.classList.remove("is-drop-target");
    },
    dragEnd() {
      dragged = null;
      document.querySelectorAll(".layout-row.is-dragging,.layout-row.is-drop-target")
        .forEach(row => row.classList.remove("is-dragging", "is-drop-target"));
    },
    drop(event, id, target) {
      event.preventDefault();
      const source = dragged;
      api.dragEnd();
      if (source?.id === id) api.move(id, source.sectionId, target);
    },
    edit(id, sectionId = "") {
      const draft = state(artistById(id));
      if (draft.busy) return;
      const focusKey = document.activeElement?.dataset.apFocus || "layout-add";
      openArtistCustomSectionForm(id, sectionId, draft.sections);
      const modal = document.querySelector("#modal .artist-custom-modal");
      const form = modal?.querySelector("form");
      if (!form) return;
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", sectionId ? "Edit custom section" : "Add custom section");
      modal.querySelector(".close").setAttribute("aria-label", "Close section editor");
      form.removeAttribute("onsubmit");
      form.querySelectorAll(".field").forEach((field, index) => {
        const label = field.querySelector(":scope > label");
        const control = field.querySelector(":scope > :is(input,textarea,select)");
        if (label && control) {
          control.id ||= "layout-custom-field-" + index;
          label.htmlFor = control.id;
        }
      });
      const setFocus = () => {
        [...document.querySelectorAll("[data-ap-focus]")].find(button => button.dataset.apFocus === focusKey)?.focus();
      };
      const backdrop = modal.closest("#modal");
      const watchClose = new MutationObserver(() => {
        if (backdrop.isConnected) return;
        watchClose.disconnect();
        setFocus();
      });
      watchClose.observe(document.body, { childList: true });
      form.querySelector('[name="label"]').focus();
      backdrop.addEventListener("keydown", event => {
        if (document.querySelector("#cropImageModal")) return;
        if (event.key === "Escape") { event.preventDefault(); closeModal(); }
        if (event.key !== "Tab") return;
        const controls = [...modal.querySelectorAll('button,input,textarea,select,a[href]')]
          .filter(control => control.tabIndex >= 0 && !control.disabled && control.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      });
      form.onsubmit = event => {
        event.preventDefault();
        const linkFields = [...form.querySelectorAll('[name="sectionLinkUrl"]')];
        for (const field of linkFields) field.setCustomValidity(
          field.value.trim() && !isExternalLink(field.value.trim()) ? "Enter an http or https URL." : "",
        );
        if (!form.reportValidity()) return;
        const existing = draft.sections.find(section => section.id === sectionId);
        const section = readArtistCustomSection(new FormData(form), existing, sectionId);
        closeModal();
        editDraft(id, sections => {
          const index = sections.findIndex(item => item.id === sectionId);
          if (index < 0) sections.push(section);
          else sections[index] = section;
        });
      };
      form.addEventListener("input", event => event.target.setCustomValidity?.(""));
    },
    remove(id, sectionId) {
      const section = state(artistById(id)).sections.find(item => item.id === sectionId);
      if (!section?.custom || !confirm("Remove “" + section.label + "” from the layout draft?")) return;
      editDraft(id, sections => sections.splice(sections.findIndex(item => item.id === sectionId), 1));
      document.querySelector('[data-ap-focus="layout-add"]')?.focus();
    },
    discard(id) {
      const draft = state(artistById(id));
      if (draft.busy) return;
      draft.sections = JSON.parse(draft.initial);
      draft.message = "";
      draft.conflict = false;
      remember(id, draft);
      refresh(id);
      document.querySelector('[data-ap-focus="layout-add"]')?.focus();
    },
    async publish(id) {
      const artist = artistById(id), draft = state(artist);
      if (draft.busy || !dirty(draft)) return;
      if (draft.conflict && !confirm("Replace the newer published layout with this draft?")) return;
      draft.busy = true;
      refresh(id);
      try {
        const saved = await root.auausaveDB.saveArtistPageBuilder(id,
          draft.sections.map(section => ({ ...section, width: widths.find(([, , size]) => size === span(section))[0] })));
        db.siteSettings.artistPageBuilders[id] = structuredClone(saved);
        draft.sections = structuredClone(saved);
        draft.initial = JSON.stringify(saved);
        draft.conflict = false;
        draft.message = "Published";
        remember(id, draft);
        save(false);
      } catch (error) {
        draft.message = error.message || "Could not publish the layout. Your draft is kept.";
      } finally {
        draft.busy = false;
        refresh(id);
        if (artistManagerArtistId === id && artistManagerTab === "layout") {
          document.querySelector('[data-ap-focus="layout-add"]')?.focus({ preventScroll: true });
        }
      }
    },
    applyPublic(main, sections) {
      if (!main || !configured(sections)) return;
      const panels = [...main.querySelectorAll("[data-save-panel]"), main];
      for (const panel of panels) {
        const nodes = new Map([...panel.children]
          .filter(node => node.dataset.artistLayoutSection && node.style.display !== "none")
          .map(node => [node.dataset.artistLayoutSection, node]));
        for (const group of rows(sections.filter(section => nodes.has(section.id) && section.id !== "hero"))) {
          if (group.length === 1 && span(group[0]) === 12) continue;
          const wrapper = document.createElement("div");
          wrapper.className = "container artist-section-width-row";
          nodes.get(group[0].id).before(wrapper);
          for (const section of group) {
            const node = nodes.get(section.id);
            node.style.setProperty("--artist-layout-span", span(section));
            wrapper.append(node);
          }
        }
      }
      const hero = main.querySelector('[data-artist-layout-section="hero"]');
      const setting = sections.find(section => section.id === "hero");
      if (hero && setting && span(setting) !== 12) {
        hero.classList.add("artist-layout-hero-width");
        hero.style.setProperty("--artist-layout-span", span(setting));
      }
    },
  };
  root.ArtistLayout = api;
})(typeof window === "undefined" ? globalThis : window);
