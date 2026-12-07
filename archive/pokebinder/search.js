import { searchMatcher } from "./library.js";
import { create, button, icon, searchEmptyState } from "./ui.js";

export function setupCatalogSearch({ logo, sets, catalog, loadCards, getBinders, currentBinder, openCard, searchControls, refreshControls }) {
  const root = document.querySelector("#global-search");
  const input = root.querySelector("input");
  const results = root.querySelector("#search-results");
  const toggle = document.querySelector("#search-toggle");
  const sheet = root.querySelector("#search-sheet");
  const field = root.querySelector(".catalog-field");
  const prompt = sheet.querySelector(".search-prompt");
  const mobile = matchMedia("(max-width: 800px)");
  toggle.append(icon("search"));
  root.querySelector(".catalog-field").prepend(icon("search"));
  let version = 0;
  let selectedBinder = "";

  function close(restoreFocus = false) {
    version++;
    input.value = "";
    results.hidden = true;
    prompt.hidden = false;
    const wasOpen = sheet.open;
    if (wasOpen) {
      sheet.close();
      sheet.before(field, results);
    }
    if (restoreFocus) (wasOpen ? toggle : input).focus();
  }

  let lastContext;
  function binderContext() {
    return JSON.stringify([currentBinder(), Object.entries(getBinders()).map(([id, binder]) => [id, binder.name])]);
  }
  function draw(loading = false) {
    const term = input.value.trim();
    results.replaceChildren();
    results.hidden = !term;
    prompt.hidden = Boolean(term);
    if (!term) return;
    lastContext = binderContext();
    const binders = getBinders();
    let destination = currentBinder();
    if (!destination && Object.keys(binders).length) {
      const select = create("select", "collection-select");
      select.setAttribute("aria-label", "Collect in binder");
      select.add(new Option("Choose a binder…", ""));
      for (const [id, binder] of Object.entries(binders)) select.add(new Option(binder.name, id));
      select.value = selectedBinder in binders ? selectedBinder : "";
      destination = select.value;
      select.onchange = () => { selectedBinder = select.value; draw(); };
      results.append(select);
    }
    const rank = searchMatcher(term);
    const groups = [document.createDocumentFragment(), document.createDocumentFragment()];
    let matches = 0;
    for (const set of sets) {
      const relevance = rank(set.name);
      if (relevance >= 0) {
        const link = create("a", "catalog-detail catalog-set");
        link.href = "#" + set.id;
        const image = logo(set);
        image.alt = "";
        const label = create("span");
        label.append(create("strong", "", set.name), create("small", "", `Set · ${set.total} cards`));
        link.append(image, label, icon("chevron-right"));
        link.onclick = () => close();
        groups[relevance].append(link);
        matches++;
      }
    }
    for (const set of sets) {
      for (const card of catalog.get(set.id) || []) {
        const relevance = rank(card.name + " " + set.name + " #" + card.number);
        if (relevance < 0) continue;
        const row = create("div", "catalog-match");
        const detail = button("", null, "catalog-detail");
        const image = create("img");
        image.alt = "";
        image.src = card.images.small;
        image.loading = "lazy";
        const label = create("span");
        label.append(create("strong", "", card.name), create("small", "", set.name + " · #" + card.number));
        detail.append(image, label, icon("chevron-right"));
        detail.onclick = () => { close(true); openCard(card, set); };
        const controls = searchControls(card, destination);
        controls.classList.add("catalog-collect");
        controls.title = destination ? binders[destination].name : "Choose a binder to collect";
        row.append(detail, controls);
        groups[relevance].append(row);
        matches++;
      }
    }
    results.append(...groups);
    const message = loading ? "Searching cards…" : catalog.size < sets.length ? "Some sets couldn’t load. Search again to retry." : "";
    if (message) results.append(create("p", "muted", message));
    else if (!matches) results.append(searchEmptyState("No matching sets or cards.", "Clear search", () => {
      input.value = "";
      draw();
      input.focus();
    }));
  }

  input.oninput = async () => {
    const request = ++version;
    draw(catalog.size < sets.length);
    if (!input.value.trim() || catalog.size === sets.length) return;
    await Promise.allSettled(sets.map(loadCards));
    if (version === request) draw();
  };
  const viewport = window.visualViewport;
  function fitKeyboard() {
    if (!viewport || !sheet.open) return;
    sheet.style.setProperty("--search-visible-height", `${viewport.height - 12}px`);
    sheet.style.setProperty("--search-keyboard-inset", `${Math.max(0, innerHeight - viewport.height - viewport.offsetTop)}px`);
  }
  viewport?.addEventListener("resize", fitKeyboard);
  viewport?.addEventListener("scroll", fitKeyboard);
  toggle.onclick = () => {
    sheet.prepend(field);
    sheet.append(results);
    sheet.showModal();
    input.focus({ preventScroll: true });
    fitKeyboard();
  };
  sheet.addEventListener("close", () => {
    if (!sheet.open && field.parentElement === sheet) {
      sheet.before(field, results);
      close();
    }
  });
  sheet.addEventListener("click", event => {
    if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) close(true);
  });
  mobile.addEventListener("change", () => close());
  root.querySelector("#search-close").onclick = () => close(true);
  root.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); close(true); }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const actions = [input, ...results.querySelectorAll("a, button:enabled, select")];
      const next = actions.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1);
      if (actions[next]) { event.preventDefault(); actions[next].focus(); }
    }
  });
  document.addEventListener("pointerdown", event => { if (!root.contains(event.target)) close(); });
  root.addEventListener("focusout", event => { if (event.relatedTarget && !root.contains(event.relatedTarget)) close(); });
  window.addEventListener("hashchange", () => close());
  return {
    refresh() {
      if (!input.value) return;
      if (lastContext !== binderContext()) draw();
      else results.querySelectorAll("[data-controls]").forEach(refreshControls);
    },
    setAvailable(value) { root.hidden = toggle.hidden = !value; if (!value) { close(); selectedBinder = ""; } },
  };
}
