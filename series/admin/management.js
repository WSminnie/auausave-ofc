(() => {
  const S = SeriesFeature,
    e = S.components.e;
  let kind = "series",
    seriesId = "",
    request = 0;
  const expanded = new Set();
  for (const type of ["popstate", "hashchange", "publicroutechange"])
    window.addEventListener?.(
      type,
      () =>
        document
          .querySelectorAll(".series-options[open],.series-confirm[open]")
          .forEach((dialog) => dialog.close()),
      true,
    );
  function tabs() {
    return `<nav class="series-section-nav" aria-label="Series management">${Object.entries(S.types)
      .map(
        ([key, value]) =>
          `<button type="button" data-kind="${key}" ${key === kind ? 'aria-current="page"' : ""}>${value.label}</button>`,
      )
      .join("")}</nav>`;
  }
  const active = (ticket) =>
    ticket === request &&
    (window.PublicRoutes?.resolve(location) || location.hash.slice(1)) === "admin" &&
    adminTab === "series" &&
    adminAuthenticated;
  const titleOf = (row) => row.title_en || row.title || "EP." + row.episode_number;
  const dateLabel = (value) => {
    const date = new Date(value + "T00:00:00Z");
    return Number.isNaN(date.getTime())
      ? ""
      : new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(date);
  };
  function rowMeta(row, kind, parent, counts) {
    if (kind === "series") return `${counts.get(row.id) || 0} Episodes`;
    if (kind === "episodes")
      return [
        `EP.${row.episode_number}`,
        dateLabel(row.air_date) ? "Air date " + dateLabel(row.air_date) : parent.title_en,
      ]
        .filter(Boolean)
        .join(" · ");
    return [row.type, dateLabel(row.date), parent.title_en].filter(Boolean).join(" · ");
  }
  function renderRows(rows, kind, parent, counts) {
    return `<div class="series-admin-list">${rows
      .map((row, index) => {
        const title = titleOf(row);
        const badge =
          kind === "series" && row.is_default && row.visible
            ? '<span class="series-default-badge">DEFAULT</span>'
            : "";
        return `<article data-series-row="${index}"><div class="series-row-position"><span draggable="true" class="series-drag-handle" title="Drag to reorder" aria-hidden="true">⠿</span><span>${index + 1}</span></div><div class="series-row-copy"><div class="series-row-title"><h3 title="${e(title)}">${e(title)}</h3>${badge}</div><p>${e(rowMeta(row, kind, parent, counts))}</p>${parent && row.visible && !parent.visible ? "<p>Not public while the parent series is hidden.</p>" : ""}</div><div class="series-row-controls">${S.reordering.controls(index, rows.length, title)}${S.publication.controls(row, index)}<button type="button" class="series-row-edit" data-edit>Edit</button><button type="button" class="series-row-more" data-more aria-haspopup="dialog" aria-expanded="false" aria-label="More options for ${e(title)}">⋯</button></div></article>`;
      })
      .join("")}</div>`;
  }
  function openOptions(trigger, options) {
    const { row, kind, parent, index, count, meta, edit, move, setDefault, remove } = options;
    const title = titleOf(row);
    const story = parent || row;
    const mobile = matchMedia("(max-width: 767px)").matches;
    const dialog = document.createElement("dialog");
    dialog.className = "series-options";
    dialog.setAttribute("aria-label", `More options for ${title}`);
    const action = (key, icon, label, detail = "", disabled = false) =>
      `<button type="button" data-action="${key}" ${disabled ? "disabled" : ""}><span aria-hidden="true">${icon}</span>${label}${detail ? `<small>${detail}</small>` : ""}</button>`;
    const site = story.slug
      ? `/series/${encodeURIComponent(story.slug)}${kind === "episodes" ? "#episodes" : kind === "series" ? "" : "#related"}`
      : "";
    const defaultAction =
      kind === "series" && !(row.is_default && row.visible)
        ? action("default", "☆", "Set as Default", row.visible ? "" : "Publish first", !row.visible)
        : "";
    dialog.innerHTML = `<div class="series-options-head"><div><strong>${e(title)}</strong><p>Position ${index + 1} of ${count} · ${e(meta)} · ${row.visible ? "Published" : "Hidden"}</p></div></div><div class="series-option-actions">${mobile ? action("edit", adminCalendarIcon("edit"), "Edit") + action("up", "↑", "Move up", index ? `to position ${index}` : "", !index) + action("down", "↓", "Move down", index < count - 1 ? `to position ${index + 2}` : "", index === count - 1) : ""}${defaultAction}${site ? `<a href="${e(site)}" target="_blank" rel="noopener"><span aria-hidden="true">${adminSidebarIcon("ExternalLink")}</span>View on website</a>` : ""}${action("delete", adminCalendarIcon("trash"), `Delete ${S.types[kind].singular.toLowerCase()}…`)}</div><button type="button" data-action="close" class="series-options-close">Close</button>`;
    const close = () => {
      dialog.close();
      dialog.remove();
      trigger.setAttribute("aria-expanded", "false");
      trigger.focus({ preventScroll: true });
    };
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener(
      "close",
      () => {
        dialog.remove();
        trigger.setAttribute("aria-expanded", "false");
      },
      { once: true },
    );
    dialog.addEventListener("click", (event) => {
      const button = event.target.closest("[data-action]");
      if (event.target === dialog) {
        const rect = dialog.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          close();
      }
      if (!button) return;
      close();
      const key = button.dataset.action;
      if (key === "edit") edit();
      if (key === "up") move(-1);
      if (key === "down") move(1);
      if (key === "default") setDefault();
      if (key === "delete") confirmDelete(title, kind, remove);
    });
    document.body.append(dialog);
    if (!mobile) {
      const rect = trigger.getBoundingClientRect();
      dialog.style.setProperty("--menu-right", `${innerWidth - rect.right}px`);
      dialog.style.setProperty("--menu-top", `${Math.min(rect.bottom + 6, innerHeight - 206)}px`);
    }
    trigger.setAttribute("aria-expanded", "true");
    dialog.showModal();
  }
  function confirmDelete(title, kind, remove) {
    const dialog = document.createElement("dialog");
    dialog.className = "series-confirm";
    dialog.setAttribute("aria-labelledby", "series-delete-title");
    dialog.innerHTML = `<form method="dialog"><h2 id="series-delete-title">Delete ${e(title)}?</h2><p>This can't be undone.</p>${kind === "series" ? "<p>This also deletes its archive content. Schedule data is preserved.</p>" : ""}<div><button class="btn outline" value="cancel" autofocus>Cancel</button><button class="btn" value="delete">Delete</button></div></form>`;
    dialog.addEventListener(
      "close",
      () => {
        dialog.remove();
        if (dialog.returnValue === "delete") remove();
      },
      { once: true },
    );
    document.body.append(dialog);
    dialog.showModal();
  }
  S.admin = {
    async setMenuVisible(visible) {
      const { data, error } = await window.auausaveDB.session();
      if (error || !data?.session || !adminAuthenticated)
        throw new Error("กรุณาเข้าสู่ระบบอีกครั้ง");
      db.siteSettings ||= {};
      const previous = db.siteSettings.seriesMenuVisible;
      try {
        db.siteSettings.seriesMenuVisible = visible;
        save(false);
        if (!(await syncDatabaseInBackground()))
          throw new Error("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
      } catch (error) {
        if (previous === undefined) delete db.siteSettings.seriesMenuVisible;
        else db.siteSettings.seriesMenuVisible = previous;
        save(false);
        throw error;
      }
    },
    async render() {
      const ticket = ++request;
      const selectedKind = kind;
      const type = S.types[selectedKind];
      app.innerHTML = `<div class="admin"><div class="admin-shell">${adminSidebarMarkup()}<main class="admin-main series-admin series-workspace"><div class="admin-top"><div><h1><span>SERIES MANAGEMENT</span><span class="series-mobile-title">SERIES</span></h1><p>Manage stories and their official archive.</p></div></div><div class="series-menu-setting"><label for="series-website-menu">Show Series in website menu</label><input id="series-website-menu" type="checkbox" role="switch" data-series-menu ${db.siteSettings?.seriesMenuVisible !== false ? "checked" : ""}><p>Hiding the menu doesn't change each series' publish status.</p><span data-menu-status role="status"></span></div>${tabs()}<div data-series-manager role="status">Loading…</div></main></div></div>`;
      insertAdminGlobalHeader(app.querySelector(".series-workspace"));
      const menuToggle = app.querySelector("[data-series-menu]");
      const menuStatus = app.querySelector("[data-menu-status]");
      menuToggle.addEventListener("change", async () => {
        menuToggle.disabled = true;
        menuStatus.textContent = "Saving…";
        try {
          await S.admin.setMenuVisible(menuToggle.checked);
          menuStatus.textContent = "Saved";
        } catch {
          menuToggle.checked = db.siteSettings?.seriesMenuVisible !== false;
          menuStatus.textContent = "Could not save menu visibility. Try again.";
        } finally {
          menuToggle.disabled = false;
        }
      });
      const tabBar = app.querySelector(".series-section-nav");
      const selected = tabBar.querySelector("[aria-current]");
      tabBar.scrollLeft = Math.max(0, selected.offsetLeft - tabBar.offsetLeft - 16);
      tabBar.addEventListener("click", (event) => {
        const button = event.target.closest("[data-kind]");
        if (!button || kind === button.dataset.kind) return;
        kind = button.dataset.kind;
        admin();
        app.querySelector("[data-kind][aria-current]")?.focus({ preventScroll: true });
      });
      try {
        const parents = await S.api.list("series", { admin: true });
        if (!active(ticket)) return;
        if (seriesId && !parents.some((parent) => parent.id === seriesId)) seriesId = "";
        const rows =
          selectedKind === "series"
            ? parents
            : await S.api.list(selectedKind, { seriesId, admin: true });
        const episodes =
          selectedKind === "series" && parents.length
            ? await S.api.list("episodes", { admin: true })
            : [];
        if (!active(ticket)) return;
        const container = app.querySelector("[data-series-manager]");
        container.removeAttribute("role");
        const counts = new Map();
        for (const episode of episodes)
          counts.set(episode.series_id, (counts.get(episode.series_id) || 0) + 1);
        const grouped = parents
          .filter((parent) => !seriesId || parent.id === seriesId)
          .map((parent) => [parent, rows.filter((row) => row.series_id === parent.id)]);
        const refresh = () => {
          if (active(ticket)) admin();
        };
        const add = (parentId = seriesId) =>
          S.openEditor(selectedKind, { series_id: parentId, visible: false }, parents, refresh);
        const filter =
          selectedKind === "series"
            ? ""
            : `<label>Series <select data-parent-filter><option value="">All series</option>${parents.map((parent) => `<option value="${e(parent.id)}" ${seriesId === parent.id ? "selected" : ""}>${e(parent.title_en)}</option>`).join("")}</select></label>`;
        const groups = () =>
          grouped
            .map(([parent, children], index) => {
              const key = selectedKind + ":" + parent.id;
              return `<details class="series-admin-group" data-group="${index}" ${expanded.has(key) ? "open" : ""}><summary><h3>${e(parent.title_en)}</h3><span class="series-group-count">${children.length}<span> ${type.label}</span></span></summary><div class="series-group-content">${children.length ? renderRows(children, selectedKind, parent, counts) : ""}<button type="button" class="series-add-to-group" data-add-parent>${children.length ? "" : `<small>No ${type.label.toLowerCase()} yet.</small>`}<span>+ Add ${type.singular.toLowerCase()} to <span class="series-target-desktop">${e(parent.title_en)}</span><span class="series-target-mobile">this series</span></span></button></div></details>`;
            })
            .join("") || '<div class="series-empty">Add a series first to start its archive.</div>';
        container.innerHTML = `<div class="series-admin-toolbar"><div><h2>${type.label}${selectedKind === "series" ? ` <small>· ${rows.length}</small>` : ""}</h2>${filter}</div><button type="button" class="btn series-primary-add" data-add ${selectedKind !== "series" && !parents.length ? "disabled" : ""}>+ Add ${type.singular}</button></div>
          ${selectedKind === "series" ? '<p class="series-order-hint">Drag ⠿ or use the arrows to reorder. Changes save automatically.</p>' : ""}
          ${selectedKind === "series" ? (rows.length ? renderRows(rows, selectedKind, null, counts) : '<div class="series-empty">No series yet.</div>') : groups()}`;
        const bindRows = (scope, scopedRows, parent) => {
          const isActive = () => active(ticket);
          const publication = S.publication.bind(scope, scopedRows, selectedKind, isActive);
          const move = S.reordering.bind(
            scope,
            scopedRows,
            selectedKind,
            parent?.id || "",
            isActive,
          );
          scope.querySelectorAll("[data-series-row]").forEach((article, index) => {
            const row = scopedRows[index];
            const edit = () => S.openEditor(selectedKind, row, parents, refresh);
            article.querySelector("[data-edit]").addEventListener("click", edit);
            const more = article.querySelector("[data-more]");
            more.addEventListener("click", () =>
              openOptions(more, {
                row,
                index,
                count: scopedRows.length,
                kind: selectedKind,
                parent,
                meta: rowMeta(row, selectedKind, parent, counts),
                edit,
                move: (direction) => move(index, index + direction),
                setDefault: () => publication.setDefault(index),
                remove: async () => {
                  if (!isActive() || scope.dataset.pending) return;
                  scope.dataset.pending = "true";
                  more.disabled = true;
                  try {
                    await S.api.remove(selectedKind, row.id);
                    if (isActive()) admin();
                  } catch (error) {
                    toast(error.message);
                    delete scope.dataset.pending;
                    more.disabled = false;
                  }
                },
              }),
            );
          });
        };
        if (selectedKind === "series") bindRows(container, rows);
        else
          container.querySelectorAll("[data-group]").forEach((group, index) => {
            const [parent, children] = grouped[index];
            bindRows(group, children, parent);
            const key = selectedKind + ":" + parent.id;
            group.addEventListener("toggle", () => {
              if (group.open) expanded.add(key);
              else expanded.delete(key);
            });
            group
              .querySelector("[data-add-parent]")
              .addEventListener("click", () => add(parent.id));
          });
        container.querySelector("[data-parent-filter]")?.addEventListener("change", (event) => {
          seriesId = event.target.value;
          if (seriesId) expanded.add(selectedKind + ":" + seriesId);
          admin();
        });
        container.querySelector("[data-add]").addEventListener("click", () => add());
      } catch (error) {
        if (!active(ticket)) return;
        const container = app.querySelector("[data-series-manager]");
        container.innerHTML = `<div class="series-empty" role="alert"><p>Could not load the archive: ${e(error.message)}</p><button class="btn" data-retry>Try again</button></div>`;
        container.querySelector("[data-retry]").addEventListener("click", () => admin());
      }
    },
  };
})();
