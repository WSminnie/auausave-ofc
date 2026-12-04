(() => {
  const S = SeriesFeature;
  let opening = 0;
  function bindSections(form) {
    const scroll = form.querySelector(".series-editor-scroll");
    const sections = [...form.querySelectorAll("[data-editor-section]")];
    const nav = [...form.querySelectorAll("[data-editor-jump]")];
    const desktop = matchMedia("(min-width: 768px)");
    const expandDesktop = () => {
      if (desktop.matches)
        form.querySelectorAll("details").forEach((section) => {
          section.open = true;
        });
    };
    expandDesktop();
    desktop.addEventListener("change", expandDesktop);
    const highlight = (index) =>
      nav.forEach((button, i) => {
        if (i === index) button.setAttribute("aria-current", "location");
        else button.removeAttribute("aria-current");
      });
    const spy = () => {
      const top = scroll.getBoundingClientRect().top + 32;
      const current = sections.findLastIndex(
        (section) => section.getBoundingClientRect().top <= top,
      );
      highlight(Math.max(current, 0));
    };
    scroll.addEventListener("scroll", spy, { passive: true });
    nav.forEach((button, index) =>
      button.addEventListener("click", () => {
        sections[index].open = true;
        const panelTop = scroll.getBoundingClientRect().top;
        scroll.scrollTop += sections[index].getBoundingClientRect().top - panelTop - 12;
        highlight(index);
      }),
    );
    form.addEventListener(
      "invalid",
      (event) => {
        for (
          let parent = event.target.parentElement;
          parent && parent !== form;
          parent = parent.parentElement
        )
          if (parent.tagName === "DETAILS") parent.open = true;
      },
      true,
    );
    const cast = form.querySelector('[data-repeat="cast"] [data-rows]');
    const castCount = form.querySelector('[data-editor-section="5"] > summary small');
    const observer = new MutationObserver(() => {
      if (castCount && cast) castCount.textContent = `${cast.children.length} members`;
    });
    if (cast) observer.observe(cast, { childList: true });
    return () => {
      desktop.removeEventListener("change", expandDesktop);
      observer.disconnect();
    };
  }
  function bindImages(form) {
    form.addEventListener("click", (event) => {
      const button = event.target.closest("[data-image-replace], [data-image-remove]");
      if (!button) return;
      const input = button.closest("[data-series-image]").querySelector('input[type="file"]');
      if (button.hasAttribute("data-image-remove")) {
        removeUploadedImage(button.dataset.imageField);
        input.value = "";
        input.focus();
      } else input.click();
    });
    form.addEventListener("dragover", (event) => {
      if (event.target.closest(".series-dropzone") && event.dataTransfer.types.includes("Files"))
        event.preventDefault();
    });
    form.addEventListener("drop", (event) => {
      const zone = event.target.closest(".series-dropzone");
      if (!zone || !event.dataTransfer.files.length) return;
      event.preventDefault();
      const input = zone.querySelector("input");
      input.files = event.dataTransfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  S.openEditor = async (kind, item = {}, parents = [], onSaved) => {
    S.images.install();
    const recordId = item.id || crypto.randomUUID();
    const ticket = ++opening;
    try {
      const related = { cast: [], links: [], media: [] };
      if (item.id && kind === "series")
        [related.cast, related.links, related.media] = await Promise.all([
          S.api.related("series_cast", "series_id", item.id),
          S.api.related("series_links", "series_id", item.id),
          S.api.related(S.types.media.table, "series_id", item.id),
        ]);
      if (item.id && kind === "episodes")
        related.links = await S.api.related("series_episode_links", "episode_id", item.id);
      if (
        ticket !== opening ||
        (window.PublicRoutes?.resolve(location) || location.hash.slice(1)) !== "admin" ||
        adminTab !== "series"
      )
        return;
      closeModal();
      const previousFocus = document.activeElement;
      const modal = document.createElement("div");
      modal.id = "modal";
      modal.className = "modal-backdrop series-editor-backdrop";
      const isSeries = kind === "series";
      const nav = isSeries
        ? `<nav class="series-editor-nav" aria-label="Editor sections">${S.forms.seriesSections.map((label, index) => `<button type="button" data-editor-jump="${index}" ${index === 0 ? 'aria-current="location"' : ""}><span>${index + 1}</span>${label}</button>`).join("")}</nav>`
        : "";
      modal.innerHTML = `<div class="modal series-admin-modal ${isSeries ? "is-series-editor" : ""}" role="dialog" aria-modal="true" aria-labelledby="series-editor-title"><div class="modal-head"><div><h2 id="series-editor-title">${item.id ? "Edit" : "Add"} ${S.types[kind].singular}</h2>${isSeries ? "<p>6 sections · jump to any section on the left</p>" : ""}</div><button type="button" class="close" data-cancel aria-label="Close">×</button></div><form><div class="series-editor-body">${nav}<div class="series-editor-scroll"><fieldset class="series-editor-fields">${S.forms[kind](item, parents, related)}</fieldset><p class="series-form-error" role="alert" hidden></p></div></div><div class="form-actions"><p>Required fields are checked when you save.</p><button type="button" class="btn outline" data-cancel>Cancel</button><button type="submit" class="btn">Save ${S.types[kind].singular}</button></div></form></div>`;
      document.body.append(modal);
      const form = modal.querySelector("form"),
        submit = form.querySelector('[type="submit"]');
      let busy = false;
      const signature = () =>
        JSON.stringify(
          [...form.querySelectorAll("input[name],select[name],textarea[name]")].map((input) => [
            input.name,
            input.value,
            input.checked,
          ]),
        );
      const initial = signature();
      const initialUrl = location.href,
        initialHistoryState = history.state;
      const cleanupSections = isSeries ? bindSections(form) : () => {};
      bindImages(form);
      const previouslyInert = app.inert;
      app.inert = true;
      document.documentElement.classList.add("series-editor-open");
      const cleanup = () => {
        observer.disconnect();
        cleanupSections();
        if (S.guardAdminNavigation === onRouteChange) delete S.guardAdminNavigation;
        window.removeEventListener("beforeunload", onBeforeUnload);
        app.inert = previouslyInert;
        document.documentElement.classList.remove("series-editor-open");
      };
      const observer = new MutationObserver(() => {
        if (!modal.isConnected) cleanup();
        else if (!app.querySelector(".series-admin")) {
          modal.remove();
          cleanup();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      const dismiss = (force = false) => {
        if (busy) return false;
        if (!force && signature() !== initial && !confirm("Discard unsaved changes?")) return false;
        if (
          cropImageState?.input?.closest(".series-admin-modal") ===
          form.closest(".series-admin-modal")
        )
          closeCropImage();
        modal.remove();
        cleanup();
        previousFocus?.focus({ preventScroll: true });
        return true;
      };
      function onRouteChange(event) {
        if (dismiss()) return false;
        event.stopImmediatePropagation();
        history.pushState(initialHistoryState, "", initialUrl);
        return true;
      }
      function onBeforeUnload(event) {
        if (!busy && signature() === initial) return;
        event.preventDefault();
        event.returnValue = "";
      }
      S.guardAdminNavigation = onRouteChange;
      window.addEventListener("beforeunload", onBeforeUnload);
      modal
        .querySelectorAll("[data-cancel]")
        .forEach((button) => button.addEventListener("click", () => dismiss()));
      modal.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          dismiss();
        }
        if (event.key !== "Tab") return;
        const controls = [
          ...modal.querySelectorAll(
            'button:not(:disabled), input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), summary',
          ),
        ].filter((control) => control.getClientRects().length);
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
      S.repeat.bind(form);
      if (kind === "series") {
        S.master.bind(form);
        S.forms.bindSeries(form);
      }
      modal.querySelector(".close").focus({ preventScroll: true });
      if (kind === "series") form.elements.slug.pattern = "[a-z0-9]+(-[a-z0-9]+)*";
      if (kind === "episodes") form.elements.episode_number.min = "1";
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy) return;
        const errorBox = form.querySelector('[role="alert"]');
        errorBox.hidden = true;
        try {
          // Only direct fields belong to the parent; repeatable rows remain relational.
          const fields = form.querySelector(".series-editor-fields > .form-grid");
          let record = {
            id: recordId,
            visible: Boolean(item.visible),
            display_order: item.display_order ?? null,
          };
          if (kind === "episodes") record.status = item.status || "UPCOMING";
          if (kind === "series") record.cover_url = item.cover_url || null;
          fields.querySelectorAll("[name]").forEach((input) => {
            if (input.type === "file") return;
            record[input.name] =
              input.type === "checkbox"
                ? input.checked
                : input.type === "number"
                  ? input.value === ""
                    ? null
                    : Number(input.value)
                  : input.value.trim() || null;
          });
          for (const key of ["official_url", "related_url"])
            if (record[key] && !validTimelineUrl(record[key]))
              throw new Error("Links must use an http:// or https:// URL.");
          const cast = S.repeat.collect(form, "cast");
          let links = S.repeat.collect(form, kind === "episodes" ? "episode-links" : "links");
          if (kind === "series") ({ record, links } = S.forms.prepareSeries(record, related.links));
          busy = true;
          form.querySelector(".series-editor-fields").disabled = true;
          submit.disabled = true;
          submit.textContent = "Saving…";
          await S.api.save(kind, record, { cast, links });
          busy = false;
          dismiss(true);
          toast(`${S.types[kind].singular} saved`);
          onSaved();
        } catch (error) {
          busy = false;
          form.querySelector(".series-editor-fields").disabled = false;
          submit.disabled = false;
          submit.textContent = `Save ${S.types[kind].singular}`;
          errorBox.textContent = error.message;
          errorBox.hidden = false;
          errorBox.scrollIntoView({ block: "nearest" });
        }
      });
    } catch (error) {
      toast(`Cannot open editor: ${error.message}`);
    }
  };
})();
