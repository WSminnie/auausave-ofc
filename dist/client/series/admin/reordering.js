(() => {
  const S = SeriesFeature;
  S.reordering = {
    controls(index, count, title) {
      const e = S.components.e;
      return `<div class="series-reorder-controls">${[-1, 1]
        .map((direction) => {
          const up = direction === -1;
          return `<button type="button" data-move="${index}" data-direction="${direction}" aria-label="Move ${e(title)} ${up ? "up" : "down"}" ${(up ? index === 0 : index === count - 1) ? "disabled" : ""}>${up ? "↑" : "↓"}</button>`;
        })
        .join("")}</div>`;
    },
    bind(container, rows, kind, seriesId, isActive) {
      const move = async (index, target) => {
        if (
          container.dataset.pending ||
          !isActive() ||
          index === target ||
          !rows[index] ||
          !rows[target]
        )
          return;
        const ids = rows.map((row) => row.id);
        ids.splice(target, 0, ids.splice(index, 1)[0]);
        container.dataset.pending = "true";
        container.querySelectorAll("button,select").forEach((control) => {
          control.disabled = true;
        });
        try {
          await S.api.reorder(kind, ids, seriesId);
          toast("Order saved");
        } catch (error) {
          toast(`Could not save order: ${error.message}`);
        } finally {
          if (isActive()) admin();
        }
      };
      container.querySelectorAll("[data-move]").forEach((button) =>
        button.addEventListener("click", () => {
          const index = Number(button.dataset.move);
          move(index, index + Number(button.dataset.direction));
        }),
      );
      let dragging = null;
      container.querySelectorAll("[data-series-row]").forEach((row) => {
        const index = Number(row.dataset.seriesRow);
        row.querySelector("[draggable]").addEventListener("dragstart", (event) => {
          if (container.dataset.pending) {
            event.preventDefault();
            return;
          }
          dragging = index;
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", rows[index].id);
        });
        row.querySelector("[draggable]").addEventListener("dragend", () => {
          dragging = null;
        });
        row.addEventListener("dragover", (event) => {
          if (dragging !== null) event.preventDefault();
        });
        row.addEventListener("drop", (event) => {
          if (dragging === null) return;
          event.preventDefault();
          move(dragging, index);
          dragging = null;
        });
      });
      return move;
    },
  };
})();
