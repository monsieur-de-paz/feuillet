(() => {
  const root = document.querySelector("#root, .presentation-stage");
  if (!root) return;

  const pin = "[data-feuillet-pin-row]";
  const offsetProperty = "--feuillet-table-row-offset";
  const tables = new Map();
  let frame = 0;
  let needsScan = true;

  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }

  const sizes = new ResizeObserver(schedule);
  sizes.observe(root);

  function scan() {
    const next = new Map();
    for (const cell of root.querySelectorAll(`table > tbody > tr > ${pin}`)) {
      const row = cell.parentElement;
      const table = row.closest("table");
      if (!next.has(table)) next.set(table, { row, cells: [] });
      next.get(table).cells.push(cell);
    }
    for (const [table, previous] of tables) {
      if (!next.has(table)) {
        sizes.unobserve(table);
        table.style.removeProperty(offsetProperty);
      } else {
        const current = next.get(table);
        current.offset = previous.offset;
      }
    }
    for (const [table, current] of next) {
      if (!tables.has(table)) {
        sizes.observe(table);
        current.offset = 0;
      }
    }
    tables.clear();
    for (const [table, current] of next) tables.set(table, current);
  }

  function measure() {
    frame = 0;
    if (needsScan) {
      needsScan = false;
      scan();
    }
    if (!tables.size) return;

    // The table wrapper still scrolls horizontally. Move the original cells
    // along the page's vertical scroll without making that wrapper a viewport.
    let edge = window.visualViewport?.offsetTop || 0;
    const bar = document.querySelector(".page-navigation, .reader-header");
    if (bar && ["sticky", "fixed"].includes(getComputedStyle(bar).position))
      edge = Math.max(edge, bar.getBoundingClientRect().bottom);

    const changes = [];
    for (const [table, state] of tables) {
      let offset = 0;
      const box = table.getBoundingClientRect();
      const slide = table.closest(".presentation-slide");
      const top = slide ? Math.max(edge, slide.getBoundingClientRect().top) : edge;
      if (box.height && box.bottom > top && box.top < top) {
        const rowTop = state.row.getBoundingClientRect().top;
        const height = Math.max(...state.cells.map((cell) => cell.offsetHeight));
        offset = Math.max(0, Math.min(top - rowTop, box.bottom - rowTop - height));
      }
      if (offset !== state.offset) changes.push([table, state, offset]);
    }
    for (const [table, state, offset] of changes) {
      state.offset = offset;
      if (offset) table.style.setProperty(offsetProperty, `${offset}px`);
      else table.style.removeProperty(offsetProperty);
    }
  }

  const observer = new MutationObserver(() => {
    needsScan = true;
    schedule();
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-feuillet-pin-row", "hidden", "open"],
  });
  const readerHeader = document.querySelector(".reader-header");
  if (readerHeader) sizes.observe(readerHeader);
  window.addEventListener("scroll", schedule, { capture: true, passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  window.visualViewport?.addEventListener("resize", schedule);
  window.visualViewport?.addEventListener("scroll", schedule);
  window.addEventListener("pageshow", schedule);
  schedule();
})();
