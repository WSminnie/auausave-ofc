(() => {
  const S = SeriesFeature,
    e = S.components.e;
  const field = (name, label, value = "", type = "text", required = false, placeholder = "") =>
    `<label class="field"><span>${e(label)}</span><input name="${e(name)}" type="${type}" value="${e(value)}" ${placeholder ? `placeholder="${e(placeholder)}"` : ""} ${required ? "required" : ""} ${type === "number" ? 'step="1"' : ""}></label>`;
  const area = (name, label, value = "") =>
    `<label class="field full"><span>${e(label)}</span><textarea name="${e(name)}" rows="3">${e(value)}</textarea></label>`;
  const select = (name, label, options, value) =>
    `<label class="field"><span>${e(label)}</span><select name="${name}">${options.map((option) => `<option value="${e(option.value ?? option)}" ${(option.value ?? option) === value ? "selected" : ""}>${e(option.label ?? option)}</option>`).join("")}</select></label>`;
  // Retain the shared upload and crop handlers and their preview/field IDs.
  const imageIcon =
    '<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 5-5 4 4 4-4 5 5"/></svg>';
  const image = (name, label, value) =>
    `<div class="field full series-image-field" data-series-image><strong>${e(label)}</strong><small>${name === "banner_url" ? "1600 × 400 px · " : ""}JPG, PNG or WebP · resized automatically</small><label class="series-dropzone"><span class="series-dropzone-prompt">${imageIcon}<span class="series-drop-desktop">Drop image here or browse</span><span class="series-drop-mobile">Tap to choose image</span></span><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="${e(label)}" onchange="handleImageUpload(this,'${name}')"></label><div id="uploadPreview_${name}" class="series-image-preview ${value ? "has-image" : ""}" ${name === "banner_url" ? "data-banner-preview" : ""}>${value ? `<img src="${e(value)}" alt="${e(label)} preview">` : ""}</div><input type="hidden" name="${name}" value="${e(value || "")}"><div class="series-image-actions"><button type="button" data-image-replace aria-label="Replace ${e(label.toLowerCase())}">Replace</button><button type="button" data-image-remove data-image-field="${name}" aria-label="Remove ${e(label.toLowerCase())}">Remove</button></div></div>`;
  const common = () => "";
  const color = (name, label, value, fallback) => {
    const hex = /^#[0-9a-f]{6}$/i.test(value || "") ? value : fallback;
    return `<div class="field series-color-field"><label for="series-${e(name)}">${e(label)}</label><div class="series-color-controls"><input type="color" data-series-color="${e(name)}" value="${e(hex)}" aria-label="Choose ${e(label.toLowerCase())}"><input id="series-${e(name)}" name="${e(name)}" value="${e(hex)}" pattern="#[0-9a-fA-F]{6}" maxlength="7" spellcheck="false" aria-describedby="series-theme-help"></div></div>`;
  };
  const parent = (item, rows) =>
    select(
      "series_id",
      "Series",
      rows.map((row) => ({ value: row.id, label: row.title_en })),
      item.series_id || rows[0]?.id,
    );
  S.fields = { field, area, select, image, common, parent, color };
})();
