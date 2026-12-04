(() => {
  const S = SeriesFeature,
    F = S.fields;
  const broadcastField = (item, name, flag, label, channel) =>
    `<div class="full series-broadcast-setting"><label class="series-display-option"><input type="checkbox" role="switch" name="${flag}" ${item[flag] !== false ? "checked" : ""}><span>Show ${channel} on website</span></label>${F.area(name, label, item[name])}</div>`;
  const buttonSettings = (item, related) => {
    const defaults = S.detailView.buttons({
      ...item,
      links: related.links || [],
      media: related.media || item.media || [],
    });
    return `<fieldset class="series-button-settings"><legend>Series buttons</legend><p class="series-field-help">Set each button's text and link. Turn it off to hide it. Blank fields use their automatic values.</p>${[
      ["primary", "Main button"],
      ["secondary", "Left button"],
      ["tertiary", "Right button"],
    ]
      .map(([prefix, title], index) => {
        const button = defaults[index];
        return `<details class="series-button-slot" data-button-slot="${prefix}" ${prefix === "primary" ? "open" : ""}><summary><strong>${title}</strong><small>${S.components.e(button.text)} · ${button.enabled ? "Shown" : "Hidden"}</small></summary><div class="series-button-slot-fields"><label class="series-display-option"><input type="checkbox" role="switch" name="show_${prefix}_button" ${button.enabled ? "checked" : ""} aria-label="Show ${title.toLowerCase()}"><span>Show button</span></label><label class="field"><span>Button text</span><input name="${prefix}_button_text" aria-label="${title} text" value="${S.components.e(item[prefix + "_button_text"] || "")}" placeholder="${S.components.e(button.text)}"></label><label class="field"><span>Button link</span><input name="${prefix}_button_url" type="url" aria-label="${title} link" value="${S.components.e(item[prefix + "_button_url"] || "")}" placeholder="${S.components.e(button.url || "https://…")}"></label></div></details>`;
      })
      .join("")}</fieldset>`;
  };
  S.forms.seriesSections = ["Basics", "Look", "Content", "Buttons", "Broadcast", "Cast"];
  const section = (index, content, summary = "") => {
    const title =
      index === 3
        ? "Series buttons"
        : index === 5
          ? "Cast / Characters"
          : S.forms.seriesSections[index];
    return `<details class="series-editor-section" data-editor-section="${index}" ${index < 4 ? "open" : ""}><summary><span>${index + 1}</span><strong>${title}</strong>${summary ? `<small>${summary}</small>` : ""}</summary><div class="series-section-fields">${content}</div></details>`;
  };
  S.forms.series = (item, _parents, related) => `<div class="form-grid series-parent-fields">
    ${section(
      0,
      `${S.master.field(item)}
      ${F.field("title_en", "Series Title EN", item.title_en, "text", true, "e.g. Mr.Fanboy Series")}${F.field("title_th", "Series Title TH", item.title_th, "text", false, "e.g. รักสุดใจนายแฟนบอย")}
      <label class="field"><span>Slug</span><span class="series-slug"><span>/series/</span><input name="slug" value="${S.components.e(item.slug || "")}" placeholder="mr-fanboy" required></span></label>
      ${F.select("status", "Status", S.types.series.statuses, item.status || "UPCOMING")}`,
    )}
    ${section(
      1,
      `${F.color("theme_bg", "Hero background", item.theme_bg, "#1C1A22")}${F.color("theme_accent", "Accent color", item.theme_accent, "#E8D49B")}
      <div class="series-hero-preview full"><div><small>Preview</small><strong data-preview-title>Series Title</strong></div><span>Watch now</span></div>
      <p class="series-contrast full" id="series-theme-help" role="status"></p>
      ${F.image("banner_url", "Banner image", item.banner_url || item.cover_url)}`,
    )}
    ${section(
      2,
      `${F.area("description", "Description / Synopsis", item.description)}
      ${F.field("premiere_date", "Premiere date", item.premiere_date, "date")}
      <label class="field full"><span>Official hashtags</span><input name="official_hashtag" value="${S.components.e(item.official_hashtag || "")}" aria-describedby="series-hashtag-help" placeholder="#ชื่อซีรีส์ #SeriesName"><small id="series-hashtag-help">Start each tag with # and separate with spaces. Each tag links to X search.</small></label>`,
    )}
    ${section(3, buttonSettings(item, related))}
    ${section(4, broadcastField(item, "broadcast_info", "show_broadcast_info", "Broadcast information", "TV") + broadcastField(item, "streaming_info", "show_streaming_info", "Streaming information", "UNCUT"), "TV · UNCUT")}
    </div>${section(5, S.repeat.group("cast", "Cast / Characters", related.cast), `${related.cast.length} members`)}`;
  S.forms.prepareSeries = (values, existingLinks = []) => {
    const { official_x_url, ...record } = values;
    for (const prefix of ["primary", "secondary", "tertiary"])
      if (record[prefix + "_button_url"]) {
        const url = validTimelineUrl(record[prefix + "_button_url"]);
        if (!url) throw new Error("Button links must use an http:// or https:// URL.");
        record[prefix + "_button_url"] = url;
      }
    for (const key of ["theme_bg", "theme_accent"])
      if (record[key] && !/^#[0-9a-f]{6}$/i.test(record[key]))
        throw new Error("Enter a six-digit hex color, such as #221833.");
    const theme = S.detailView.theme(record);
    if (
      (record.theme_bg && theme.bg !== record.theme_bg) ||
      (record.theme_accent && theme.accent !== record.theme_accent)
    )
      throw new Error(
        "Choose a darker background and a contrasting accent color for readable text.",
      );
    let links = existingLinks.map((row) => ({ ...row }));
    if (Object.hasOwn(values, "official_x_url")) {
      const url = validTimelineUrl(official_x_url || "");
      if (official_x_url && (!url || !S.components.officialXLink([{ url }])))
        throw new Error("Official on X must use an X or Twitter URL.");
      links = links.filter((row) => !S.components.officialXLink([row]));
      if (url) links.unshift({ label: "Official on X", url, display_order: 0 });
    }
    return { record, links };
  };
  S.forms.bindSeries = (form) => {
    form.querySelectorAll("[data-series-color]").forEach((picker) => {
      const hex = form.elements.namedItem(picker.dataset.seriesColor);
      picker.addEventListener("input", () => {
        hex.value = picker.value.toUpperCase();
      });
      hex.addEventListener("input", () => {
        if (/^#[0-9a-f]{6}$/i.test(hex.value)) picker.value = hex.value;
      });
    });
    const preview = form.querySelector(".series-hero-preview");
    const hint = form.querySelector(".series-contrast");
    const luminance = (hex) => {
      const channels = hex
        .slice(1)
        .match(/../g)
        .map((value) => parseInt(value, 16) / 255);
      const [r, g, b] = channels.map((value) =>
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
      );
      return r * 0.2126 + g * 0.7152 + b * 0.0722;
    };
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const update = () => {
      const { theme_bg, theme_accent, title_en, title_th } = form.elements;
      const bg = theme_bg.value,
        accent = theme_accent.value;
      const valid = [bg, accent].every((value) => /^#[0-9a-f]{6}$/i.test(value));
      if (valid) {
        preview.style.setProperty("--preview-bg", bg);
        preview.style.setProperty("--preview-accent", accent);
      }
      const good =
        valid && ratio(luminance(bg), 1) >= 4.5 && ratio(luminance(bg), luminance(accent)) >= 4.5;
      preview.querySelector("[data-preview-title]").textContent =
        title_en.value || title_th.value || "Series Title";
      hint.textContent = good
        ? "✓ Good contrast"
        : "Low contrast. Choose a darker background and a contrasting accent.";
      hint.classList.toggle("is-warning", !good);
      form.querySelectorAll("[data-button-slot]").forEach((slot) => {
        const prefix = slot.dataset.buttonSlot;
        const input = form.elements[prefix + "_button_text"];
        slot.querySelector("summary small").textContent =
          (input.value || input.placeholder) +
          " · " +
          (form.elements["show_" + prefix + "_button"].checked ? "Shown" : "Hidden");
      });
    };
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    update();
  };
})();
