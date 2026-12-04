(() => {
  const S = SeriesFeature,
    e = S.components.e;
  S.publication = {
    controls(row, index) {
      const title = row.title_en || row.title || `Episode ${row.episode_number}`;
      return `<div class="series-publication-controls"><button type="button" class="series-publish-toggle" role="switch" aria-checked="${Boolean(row.visible)}" aria-label="Publish ${e(title)}" data-publish="${index}"><span aria-hidden="true" class="series-switch-track"></span><span>${row.visible ? "Published" : "Hidden"}</span></button></div>`;
    },
    bind(container, rows, kind, isActive) {
      const run = async (operation) => {
        if (!isActive() || container.dataset.pending) return;
        container.dataset.pending = "true";
        container.querySelectorAll("button,select").forEach((control) => {
          control.disabled = true;
        });
        try {
          await operation();
          toast("Series display updated");
        } catch (error) {
          toast(`Could not update display: ${error.message}`);
        } finally {
          if (isActive()) admin();
        }
      };
      container.querySelectorAll("[data-publish]").forEach((button) =>
        button.addEventListener("click", () => {
          const row = rows[Number(button.dataset.publish)];
          run(() => S.api.setVisible(kind, row.id, !row.visible));
        }),
      );
      return { setDefault: (index) => run(() => S.api.setDefault(rows[index].id)) };
    },
  };
})();
