import { marketValue, updateOwnedValue } from "./market.js";
import { setupCatalogSearch } from "./search.js";
import {
  connectAccount,
  isSignedIn,
  syncChange,
  openSignIn,
} from "./account.js";
import {
  create,
  icon,
  button,
  iconButton,
  searchEmptyState,
  rarityBadge,
  cardTypes,
  typeBadge,
  setupPreferences,
  closeDialog,
} from "./ui.js";
import {
  localBinder,
  normalizeCards,
  binderColors,
  binderIcons,
  statLabels, defaultStats,
} from "./collection.js";
import { readLibrary, highlight, searchMatcher } from "./library.js";
import { attachDropdown, multiFilter } from "./dropdowns.js";
import { openDetails } from "./details.js";

const sets = [
  {
    id: "base1",
    name: "Base Set",
    year: 1999,
    total: 102,
    release: "January 9, 1999",
    color: "#7770ff",
    history:
      "The original English Pokémon TCG expansion introduced the first generation of Pokémon to the tabletop. Its 102-card checklist includes the iconic holographic Charizard, Blastoise, and Venusaur.",
  },
  {
    id: "base2",
    name: "Jungle",
    year: 1999,
    total: 64,
    release: "June 16, 1999",
    color: "#28b888",
    history:
      "The first English expansion after Base Set brought 64 more cards to collectors. Jungle features Pokémon such as Eevee, Snorlax, and the Eevee evolutions, with both holographic and non-holographic versions of its rare cards.",
  },
  {
    id: "base3",
    name: "Fossil",
    year: 1999,
    total: 62,
    release: "October 10, 1999",
    color: "#f1a649",
    history:
      "Fossil completed the original trio of English releases with prehistoric Pokémon and legendary birds. Its 62-card checklist introduced favorites including Dragonite, Gengar, and the fossil Pokémon.",
  },
  {
    id: "base4",
    name: "Base Set 2",
    year: 2000,
    total: 130,
    release: "February 24, 2000",
    color: "#e36bb5",
    history:
      "Base Set 2 revisited the early collection with 130 cards drawn from Base Set and Jungle. The distinctive Poké Ball “2” expansion symbol sets these reprints apart from their original releases.",
  },
  {
    id: "base5", name: "Team Rocket", year: 2000, total: 83,
    release: "April 24, 2000", color: "#bf4553",
    history: "Team Rocket introduced Dark Pokémon and Trainer cards built around the villainous team. Its checklist includes the secret holographic Dark Raichu, numbered 83/82.",
  },
  {
    id: "gym1", name: "Gym Heroes", year: 2000, total: 132,
    release: "August 14, 2000", color: "#cb942d",
    history: "Gym Heroes introduced Gym Leader-owned Pokémon and Stadium cards. Its checklist features Brock, Misty, Lt. Surge, and Erika alongside their signature Pokémon.",
  },
  {
    id: "gym2", name: "Gym Challenge", year: 2000, total: 132,
    release: "October 16, 2000", color: "#397caa",
    history: "Gym Challenge expanded the Gym Leader collections with Pokémon belonging to Koga, Sabrina, Blaine, and Giovanni, including Blaine’s Charizard and Sabrina’s Gengar.",
  },
  {
    id: "sv3pt5", name: "Scarlet & Violet—151", year: 2023, total: 207,
    release: "September 22, 2023", color: "#ce586b",
    history: "151 revisits the original Kanto Pokémon in Pokédex order. The checklist includes 165 cards in the main set and 42 additional numbered cards.",
    checklist: "assets/sets/sv3pt5.json",
  },
];
const main = document.querySelector("#main");
const profile = document.querySelector("#profile");
const profileDialog = document.querySelector("#profile-dialog");
const username = document.querySelector("#username");
const announcement = document.querySelector("#announcement");
const catalog = new Map();
const catalogRequests = new Map();
const rarityOrder = new Map(
  ["No rarity", "Common", "Uncommon", "Rare", "Rare Holo"].map(
    (rarity, index) => [rarity, index],
  ),
);
const allCardsSets = new Set();
const isCollection = () => location.hash.startsWith("#collection");
const collectionBinderIds = () => {
  const params = new URLSearchParams(location.hash.split("?")[1] || "");
  return (params.get("binders") || params.get("binder") || "").split(",").filter(Boolean);
};
const collectionBinder = () => collectionBinderIds().length === 1 ? collectionBinderIds()[0] : "";
const binderCollectionURL = () => `#collection?binder=${encodeURIComponent(activeBinderId)}`;
let allCardsSort = "name";
let allCardsDuplicates = false;
let library = {};
try {
  library = readLibrary(localStorage);
} catch {
  /* Storage may be blocked. */
}
let guestLibrary = library;
let activeBinderId = null;
let accountId = null;
let name = "";
let quantities = {};
let view = "gallery";
try {
  view =
    localStorage.getItem("pokebinder.view") === "list" ? "list" : "gallery";
} catch {}
let typeFilter = new Set();
let rarityFilter = new Set();
let renderVersion = 0;
let searchTerm = "";
let busy = false;
let activeFilter = "all";
let cardSearch = "";
function notify(message) {
  const notice = document.querySelector("#sync-notice");
  notice.textContent = message;
  notice.hidden = !message;
}
function save(change) {
  try {
    localStorage.setItem("pokebinder.view", view);
  } catch {}
  if (!activeBinderId) return false;
  if (!isSignedIn() || busy) return false;
  library[activeBinderId] = {
    ...library[activeBinderId],
    name,
    cards: { ...quantities },
  };
  if (change)
    syncChange(activeBinderId, change).catch(() =>
      notify(
        "This change couldn’t sync. Keep this page open and check your connection.",
      ),
    );
  return true;
}

function chooseBinder(id) {
  if (!isSignedIn()) {
    openSignIn();
    return;
  }
  if (busy || !library[id]) return;
  activeBinderId = id;
  if (accountId) {
    try {
      localStorage.setItem(`pokebinder.active.${accountId}`, id);
    } catch {}
  }
  ({ name, cards: quantities } = localBinder(library[id]));
  activeFilter = "all";
  typeFilter.clear();
  rarityFilter.clear();
  cardSearch = "";
  updateProfile();
  if (location.hash && location.hash !== "#") location.hash = "#";
  else render(true);
}
function renderChooser() {
  const intro = create("section", "binder-intro");
  const heading = create("h1", "", "Your binders");
  heading.tabIndex = -1;
  intro.append(
    heading,
    create(
      "p",
      "muted",
      "Choose a binder to track your collection, or start a new one.",
    ),
  );
  main.append(intro);
  const grid = create("div", "binder-grid");
  for (const [id, binder] of Object.entries(library)) {
    const tile = create("article", "binder-tile");
    tile.style.setProperty("--binder-color", binder.color);
    const top = create("div", "binder-tile-top");
    const mark = create("span", "binder-tile-icon");
    mark.style.setProperty("--binder-color", binder.color);
    mark.append(icon(binder.icon || "book-open"));
    const highlights = create("div", "binder-highlights");
    highlights.setAttribute("aria-label", "Highest-rarity collected cards");
    populateBinderHighlights(highlights, binder);
    const more = iconButton(`Options for ${binder.name}`, "settings");
    more.classList.add("binder-tile-more");
    top.append(mark, highlights);
    more.setAttribute("aria-label", `Manage binder "${binder.name}"`);
    more.title = `Manage binder "${binder.name}"`;
    more.addEventListener("click", () => openManageBinder(id));
    const count = Object.values(binder.cards).filter(
      (value) => value > 0,
    ).length;
    const copies = Object.values(binder.cards).reduce((sum, n) => sum + n, 0);
    const open = button("Open binder", "arrow-up-right", "binder-open");
    open.addEventListener("click", () => chooseBinder(id));
    const actions = create("div", "binder-tile-actions");
    actions.append(more, open);
    tile.append(
      top,
      create("h2", "", binder.name || "My collection"),
      create(
        "p",
        "muted",
        `${copies} ${copies === 1 ? "card" : "cards"} (${count} unique)`,
      ),
      actions,
    );
    tile.addEventListener("click", (event) => {
      if (!event.target.closest("button, a, input, .dropdown-panel")) chooseBinder(id);
    });
    tile.style.setProperty("--binder-entrance-delay", `${Math.min(grid.children.length, 7) * 55 + 100}ms`);
    grid.append(tile);
  }
  const add = button("Create a binder", "plus", "binder-tile new-binder");
  add.addEventListener("click", openNewBinder);
  add.style.setProperty("--binder-entrance-delay", `${Math.min(grid.children.length, 7) * 55 + 100}ms`);
  grid.append(add);
  main.append(grid);
}
const quantity = (id) => isCollection() && !collectionBinder()
  ? Object.entries(library).filter(([key]) => !collectionBinderIds().length || collectionBinderIds().includes(key)).reduce((sum, [, binder]) => sum + (binder.cards[id] || 0), 0)
  : quantities[id] || 0;
const count = (set) =>
  Object.entries(quantities).filter(
    ([id, value]) => value > 0 && id.startsWith(set.id + "-"),
  ).length;
function progress(collected, total, label) {
  const bar = create("progress");
  bar.max = total;
  bar.value = collected;
  bar.setAttribute("aria-label", label);
  return bar;
}
function logo(set) {
  const image = create("img", "set-logo");
  image.src = ["base5", "gym1", "gym2"].includes(set.id) ? `https://images.pokemontcg.io/${set.id}/logo.png` : `assets/sets/${set.id}.png`;
  image.alt = set.name;
  image.width = 220;
  image.height = 110;
  return image;
}
function updateSummary() {
  const set = sets.find((item) => location.hash === "#" + item.id);
  const unique = set
    ? count(set)
    : sets.reduce((sum, item) => sum + count(item), 0);
  const total = set ? set.total : sets.reduce((sum, item) => sum + item.total, 0);
  for (const node of main.querySelectorAll("[data-collected]"))
    node.textContent = unique;
  for (const node of main.querySelectorAll("[data-percent]"))
    node.textContent = Math.round((unique / total) * 100) + "%";
  for (const bar of main.querySelectorAll("[data-summary-progress]"))
    bar.value = unique;
  for (const node of main.querySelectorAll("[data-copies]"))
    node.textContent = Object.entries(quantities)
      .filter(([id]) => !set || id.startsWith(set.id + "-"))
      .reduce((sum, [, value]) => sum + value, 0);
  const overview = main.querySelector(".overview-progress");
  if (overview) {
    const owned = Object.entries(quantities).filter(([, copies]) => copies > 0);
    const represented = sets.filter(item => count(item));
    const cards = [...catalog.values()].flat().filter(card => quantities[card.id]);
    const complete = represented.every(item => catalog.has(item.id));
    const top = cards.reduce((best, card) => !best || quantities[card.id] > quantities[best.id] ||
      (quantities[card.id] === quantities[best.id] && card.name.localeCompare(best.name) < 0) ? card : best, null);
    const values = {
      unique: owned.length, copies: owned.reduce((sum, [, copies]) => sum + copies, 0),
      sets: represented.length, rare: complete ? cards.filter(card => card.rarity?.includes("Rare")).length : "—",
      most: complete && top ? `${top.name} ×${quantities[top.id]}` : "—",
    };
    for (const node of main.querySelectorAll("[data-binder-stat]")) if (node.dataset.binderStat !== "value") node.textContent = values[node.dataset.binderStat];
    renderBinderProgress(overview);
  }
  const value = main.querySelector('[data-owned-value], [data-binder-stat="value"]');
  if (value) {
    const selected = collectionBinderIds();
    const collections = isCollection()
      ? Object.entries(library).filter(([id]) => !selected.length || selected.includes(id)).map(([, binder]) => binder.cards)
      : [quantities];
    updateOwnedValue(value, collections, set?.id);
  }
  for (const tile of main.querySelectorAll("[data-set]")) {
    const info = sets.find((item) => item.id === tile.dataset.set);
    tile.querySelector("[data-set-count]").textContent = count(info);
    tile.querySelector("progress").value = count(info);
    tile.querySelector("[data-set-percent]").textContent =
      Math.round((count(info) / info.total) * 100) + "%";
  }
}
function collectionControls(card, set) {
  if (!activeBinderId && !isCollection()) {
    const link = create("a", "back", "Choose a binder to collect cards");
    link.href = "#binders";
    link.onclick = () => closeDialog(document.querySelector("#card-dialog"));
    return link;
  }
  if (isCollection() && !collectionBinder()) {
    const summary = create("div", "global-card-ownership");
    const owners = Object.entries(library).filter(([id, binder]) => (!collectionBinderIds().length || collectionBinderIds().includes(id)) && (binder.cards[card.id] || 0) > 0);
    const copies = create("span", "", `${quantity(card.id)} ${quantity(card.id) === 1 ? "copy" : "copies"}`);
    const trigger = button(`${owners.length} ${owners.length === 1 ? "binder" : "binders"}`, null, "ownership-trigger");
    const panel = create("div", "ownership-popover");
    panel.setAttribute("aria-label", `Binders containing ${card.name}`);
    panel.append(create("strong", "dropdown-heading", "In these binders"));
    for (const [id, binder] of owners) {
      const link = create("a", "ownership-binder-link", binder.name);
      link.href = `#collection?binder=${encodeURIComponent(id)}`;
      link.prepend(icon(binder.icon || "book-open"));
      link.append(create("span", "option-count", binder.cards[card.id]));
      link.addEventListener("click", () => { dropdown.close(); closeDialog(document.querySelector("#card-dialog")); });
      panel.append(link);
    }
    const dropdown = attachDropdown(trigger, panel, { openOnly: true });
    let hoverTimer, closeTimer;
    function position() {
      const rect = trigger.getBoundingClientRect();
      panel.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - panel.offsetWidth - 8))}px`;
      panel.style.top = `${Math.max(8, Math.min(rect.bottom + 6, innerHeight - panel.offsetHeight - 8))}px`;
    }
    panel.addEventListener("toggle", event => { if (event.newState === "open") position(); });
    trigger.addEventListener("click", event => {
      clearTimeout(hoverTimer);
      clearTimeout(closeTimer);
      // Native popover targets toggle by default; this trigger only opens.
      if (trigger.getAttribute("aria-expanded") === "true") event.preventDefault();
      position();
    });
    trigger.addEventListener("pointerenter", event => {
      if (event.pointerType === "touch") return;
      clearTimeout(closeTimer);
      hoverTimer = setTimeout(() => {
        if (trigger.isConnected && trigger.getAttribute("aria-expanded") !== "true") { trigger.click(); position(); }
      }, 200);
    });
    const leave = () => {
      clearTimeout(hoverTimer);
      closeTimer = setTimeout(() => {
        if (!panel.matches(":hover") && !summary.contains(document.activeElement)) dropdown.close();
      }, 150);
    };
    trigger.addEventListener("pointerleave", leave);
    panel.addEventListener("pointerenter", () => clearTimeout(closeTimer));
    panel.addEventListener("pointerleave", leave);
    const separator = create("span", "ownership-separator", "·");
    separator.setAttribute("aria-hidden", "true");
    summary.append(copies, separator, trigger, panel);
    return summary;
  }
  return quantityControls(card, undefined, next => changeQuantity(card, set, next));
}

function controlQuantity(controls) {
  const id = controls.dataset.controls;
  return controls.hasAttribute("data-binder-id")
    ? library[controls.dataset.binderId]?.cards[id] || 0
    : quantity(id);
}

function quantityControls(card, binderId, setCount) {
  const controls = create("div", "collection-controls");
  controls.dataset.controls = card.id;
  if (binderId !== undefined) controls.dataset.binderId = binderId || "";
  const collect = button("Mark as collected", "plus", "collect-button");
  collect.dataset.collect = "";
  collect.addEventListener("click", () => {
    if (!controlQuantity(controls)) setCount(1);
  });
  const stepper = create("div", "stepper");
  stepper.setAttribute("role", "group");
  stepper.setAttribute("aria-label", `${card.name} copies`);
  const minus = iconButton(`Remove one ${card.name}`, "minus-bold");
  minus.dataset.minus = "";
  const plus = iconButton(`Add one ${card.name}`, "plus-bold");
  plus.dataset.plus = "";
  const number = create("span", "quantity");
  number.dataset.quantity = "";
  number.setAttribute("aria-label", "Copies owned");
  minus.addEventListener("click", () =>
    setCount(controlQuantity(controls) - 1),
  );
  plus.addEventListener("click", () =>
    setCount(controlQuantity(controls) + 1),
  );
  stepper.append(minus, number, plus);
  controls.append(collect, stepper);
  refreshControls(controls);
  return controls;
}
function refreshControls(controls) {
  const q = controlQuantity(controls);
  const collect = controls.querySelector("[data-collect]");
  const stepper = controls.querySelector(".stepper");
  const wasOwned = collect.hidden;
  const focused = controls.contains(document.activeElement);
  const disabled = busy || controls.dataset.binderId === "";
  collect.hidden = q > 0;
  collect.disabled = disabled || q > 0;
  stepper.hidden = !q;
  controls.querySelector("[data-quantity]").textContent = q;
  controls.querySelector("[data-minus]").disabled = !q || disabled;
  controls.querySelector("[data-plus]").disabled = q >= 999 || disabled;
  if (controls.isConnected && wasOwned !== collect.hidden) {
    if (focused) (q ? controls.querySelector("[data-plus]") : collect).focus({ preventScroll: true });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      (q ? stepper : collect).animate?.([
        { opacity: .25, transform: "translateY(3px) scale(.95)" },
        { opacity: 1, transform: "none" },
      ], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
}
function changeQuantity(card, set, next) {
  if (busy || !isSignedIn()) return;
  next = Math.max(0, Math.min(999, next));
  quantities[card.id] = next;
  const persisted = save({ cards: { [card.id]: next } });
  for (const controls of document.querySelectorAll("[data-controls]"))
    refreshControls(controls);
  for (const tile of main.querySelectorAll("[data-card-id]"))
    tile.classList.toggle("is-collected", quantity(tile.dataset.cardId) > 0);
  updateSummary();
  filterCards();
  announcement.textContent = `${card.name}: ${next} ${next === 1 ? "copy" : "copies"} owned.${persisted ? "" : " Browser storage is unavailable."}`;
}
function stat(label, value, marker) {
  const node = create("div", "collection-stat");
  const number = create("strong", "", value);
  if (marker) number.dataset[marker] = "";
  node.append(number, create("span", "", label));
  return node;
}
// Reveal scans only once decoded, including cached images and failures.
function imageReady(image) {
  return new Promise(resolve => {
    const finish = async () => {
      try { await image.decode(); } catch { /* Failed scans use the fallback. */ }
      resolve(image.naturalWidth > 0);
    };
    if (image.complete) finish();
    else {
      image.addEventListener("load", finish, { once: true });
      image.addEventListener("error", () => resolve(false), { once: true });
    }
  });
}
function revealChecklist(grid) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let index = 0;
  for (const tile of grid.children) {
    if (tile.hidden) continue;
    const rect = tile.getBoundingClientRect();
    // Only the initial visible cards cascade; scrolling never triggers a reveal.
    if (rect.bottom <= 0 || rect.top >= innerHeight) continue;
    tile.style.setProperty("--entrance-delay", `${Math.min(index++, 7) * 40}ms`);
    tile.classList.add("card-awaiting", "card-arrived");
    tile.addEventListener("animationend", () => {
      tile.classList.remove("card-awaiting", "card-arrived");
      tile.style.removeProperty("--entrance-delay");
    }, { once: true });
  }
}
function renderHome() {
  const hero = create("section", "home-hero");
  const text = create("div", "hero-copy");
  const eyebrow = create("p", "eyebrow");
  eyebrow.append(
    icon("sparkles"),
    document.createTextNode("YOUR COLLECTION TRACKER"),
  );
  const heading = create("h1");
  heading.tabIndex = -1;
  heading.append(
    document.createTextNode("Log your collection."),
    create("br"),
    create("span", "gradient-text", "Gotta catch ’em all."),
  );
  text.append(
    eyebrow,
    heading,
    create(
      "p",
      "hero-description",
      "Track the cards you own, count your copies, and see what’s missing from each set.",
    ),
  );
  const art = create("div", "hero-art");
  art.classList.add("collected-hero-art");
  populateHeroCards(art);
  const pattern = create("div", "hero-type-grid");
  const patternTypes = [
    "fire",
    "electric",
    "fighting",
    "psychic",
    "grass",
    "water",
    "pikachu",
    "eevee",
    "water",
    "fire",
    "gengar",
    "grass",
    "electric",
    "psychic",
    "psychic",
    "pikachu",
    "grass",
    "electric",
    "water",
    "eevee",
    "fire",
    "fighting",
    "water",
    "gengar",
    "fire",
    "psychic",
    "grass",
    "electric",
  ];
  const glyphColors = {
    fire: "#ee8664",
    water: "#53a4f1",
    grass: "#53c8a3",
    electric: "#d9b34c",
    psychic: "#bb83ed",
    fighting: "#e76ba7",
    pikachu: "#d4a635",
    eevee: "#c48b69",
    gengar: "#9c82d5",
  };
  for (let index = 0; index < 72; index++) {
    const type = patternTypes[index % patternTypes.length];
    const shape = create("span", "hero-grid-type");
    shape.style.setProperty(
      "--shape",
      `url("assets/types-outline/${type}.svg")`,
    );
    shape.style.setProperty("--glyph-color", glyphColors[type]);
    shape.style.setProperty(
      "--turn",
      [-9, 4, 0, 8, -4, 6, 0][index % 7] + "deg",
    );
    shape.style.setProperty(
      "--glyph-size",
      [22, 25, 20, 24, 23][index % 5] + "px",
    );
    pattern.append(shape);
  }
  const right = create("div", "hero-right");
  right.append(pattern, art);
  hero.append(text, right);
  main.append(hero);
  const overview = create("section", "overview");
  overview.setAttribute("aria-label", "Collection overview");
  for (const key of library[activeBinderId].summaryStats || defaultStats) {
    const item = stat(statLabels[key], "—");
    item.querySelector("strong").dataset.binderStat = key;
    overview.append(item);
  }
  const completion = create("div", "overview-progress");
  overview.append(completion);
  const heroLink = create("a", "collection-link hero-collection-link", "View all binder cards");
  heroLink.href = binderCollectionURL();
  heroLink.prepend(icon("layers"));
  overview.append(heroLink);
  right.append(overview);
  const headingRow = create("div", "section-heading");
  const copy = create("div");
  copy.append(
    create("p", "eyebrow", "POKÉMON TCG"),
    create("h2", "", "Browse by set"),
  );
  const searchWrap = create("div", "search-wrap");
  const search = create("input", "search");
  search.type = "search";
  search.placeholder = "Find a set…";
  search.setAttribute("aria-label", "Search sets");
  search.value = searchTerm;
  searchWrap.append(icon("search"), search);
  headingRow.append(copy, searchWrap);
  main.append(headingRow);
  const grid = create("div", "sets");
  const empty = searchEmptyState("No matching sets.", "Clear search", () => {
    search.value = "";
    filter();
    search.focus();
  });
  for (const set of sets) {
    const link = create("a", "set");
    link.href = "#" + set.id;
    link.dataset.set = set.id;
    link.style.setProperty("--set", set.color);
    const image = create("div", "set-art");
    image.append(logo(set), create("span", "set-year", set.year));
    const body = create("div", "set-body");
    const top = create("div", "set-title");
    top.append(create("h3", "", set.name), icon("arrow-up-right"));
    const info = create("p", "muted", `${set.total} cards · ${set.release}`);
    const labels = create("div", "progress-label");
    const label = create("span");
    const n = create("strong", "", "0");
    n.dataset.setCount = "";
    label.append(n, document.createTextNode(` / ${set.total} collected`));
    const percent = create("strong", "", "0%");
    percent.dataset.setPercent = "";
    labels.append(label, percent);
    body.append(
      top,
      info,
      labels,
      progress(count(set), set.total, `${set.name} completion`),
    );
    link.append(image, body);
    grid.append(link);
  }
  function filter() {
    searchTerm = search.value;
    const rank = searchMatcher(searchTerm);
    const ordered = [];
    for (const link of grid.children) {
      const set = sets.find((item) => item.id === link.dataset.set);
      const relevance = rank(`${set.name} ${set.year}`);
      link.hidden = relevance < 0;
      ordered.push({ node: link, relevance, index: sets.indexOf(set) });
      highlight(link.querySelector("h3"), set.name, searchTerm);
      highlight(link.querySelector(".set-year"), String(set.year), searchTerm);
    }
    orderSearchResults(grid, ordered);
    empty.hidden = [...grid.children].some((item) => !item.hidden);
  }
  search.addEventListener("input", filter);
  main.append(grid, empty);
  filter();
  updateSummary();
}
function renderBinderProgress(container) {
  const goals = sets.filter(set => library[activeBinderId]?.goalSets?.includes(set.id));
  container.replaceChildren();
  if (goals.length) {
    const owned = goals.reduce((sum, set) => sum + count(set), 0);
    const total = goals.reduce((sum, set) => sum + set.total, 0);
    const labels = create("div");
    labels.append(create("span", "", goals.map(set => set.name).join(" · ")),
      create("strong", "", `${owned}/${total} · ${Math.round(100 * owned / total)}%`));
    container.append(labels, progress(owned, total, "Binder goal completion"));
    return;
  }
  const categories = { Rare: 0, Uncommon: 0, Common: 0, Trainer: 0, Energy: 0 };
  const track = create("div", "composition-track");
  const legend = create("div", "composition-legend");
  for (const set of sets) {
    if (!count(set)) continue;
    if (!catalog.has(set.id)) {
      container.textContent = catalogRequests.has(set.id) ? "Loading card breakdown…" : "Card breakdown unavailable.";
      return;
    }
    for (const card of catalog.get(set.id)) {
      if (!quantities[card.id]) continue;
      const category = card.supertype !== "Pokémon" ? card.supertype :
        card.rarity?.includes("Rare") ? "Rare" : card.rarity;
      if (category in categories) categories[category]++;
    }
  }
  for (const [category, amount] of Object.entries(categories)) {
    const segment = create("span", category.toLowerCase());
    segment.style.flexGrow = amount;
    track.append(segment);
    legend.append(create("span", category.toLowerCase(), `${category} ${amount}`));
  }
  container.append(create("span", "", "Card breakdown"), track, legend);
}

async function populateHeroCards(art) {
  const owned = { ...quantities };
  const results = await Promise.allSettled(sets.map(loadCards));
  if (!art.isConnected) return;
  const overview = main.querySelector(".overview-progress");
  if (overview) updateSummary();
  const cards = results.flatMap(result => result.status === "fulfilled" ? result.value : [])
    .filter(card => owned[card.id] > 0)
    .sort((a, b) => (rarityOrder.get(b.rarity) || 0) - (rarityOrder.get(a.rarity) || 0) || a.name.localeCompare(b.name)).slice(0, 5);
  if (!cards.length) {
    art.append(create("p", "hero-empty muted", "Your collected cards will appear here."));
    return;
  }
  cards.forEach((card, index) => {
    const set = sets.find(item => card.id.startsWith(item.id + "-"));
    const control = button("", null, "hero-collected-card");
    control.style.setProperty("--fan-x", `${(index - (cards.length - 1) / 2) * 54}px`);
    control.style.setProperty("--fan-turn", `${(index - (cards.length - 1) / 2) * 9}deg`);
    control.style.zIndex = String(10 - Math.abs(index - (cards.length - 1) / 2));
    control.setAttribute("aria-label", `View ${card.name} card details`);
    const image = create("img"); image.alt = card.name; image.src = card.images.small;
    imageReady(image).then(() => control.classList.add("is-ready"));
    control.append(image);
    control.addEventListener("click", () => openDetails(card, set, collectionControls));
    art.append(control);
  });
}
async function populateBinderHighlights(row, binder) {
  const ownedSets = sets.filter((set) =>
    Object.entries(binder.cards).some(
      ([id, count]) => count > 0 && id.startsWith(set.id + "-"),
    ),
  );
  if (!ownedSets.length) {
    row.hidden = true;
    return;
  }
  for (let index = 0; index < 3; index++)
    row.append(create("span", "binder-card-skeleton"));
  const results = await Promise.allSettled(ownedSets.map(loadCards));
  if (!row.isConnected) return;
  const cards = results
    .flatMap((result) => (result.status === "fulfilled" ? result.value : []))
    .filter((card) => (binder.cards[card.id] || 0) > 0)
    .sort(
      (a, b) =>
        (rarityOrder.get(b.rarity || "No rarity") ?? 0) -
          (rarityOrder.get(a.rarity || "No rarity") ?? 0) ||
        a.number.localeCompare(b.number, "en", { numeric: true }),
    )
    .slice(0, 4);
  row.replaceChildren();
  if (!cards.length) {
    row.hidden = true;
    return;
  }
  for (const card of cards) {
    const image = create("img", "binder-card-preview");
    image.src = card.images.small;
    image.alt = `${card.name} · ${card.rarity || "No rarity"}`;
    image.title = image.alt;
    image.width = 44;
    image.height = 62;
    image.loading = "eager";
    image.decoding = "async";
    image.addEventListener("error", () => image.remove(), { once: true });
    row.append(image);
  }
}
async function loadCards(set) {
  if (catalog.has(set.id)) return catalog.get(set.id);
  if (catalogRequests.has(set.id)) return catalogRequests.get(set.id);
  const request = fetchCards(set).finally(() => catalogRequests.delete(set.id));
  catalogRequests.set(set.id, request);
  return request;
}
async function fetchCards(set) {
  if (catalog.has(set.id)) return catalog.get(set.id);
  for (const source of [
    ...(set.checklist ? [set.checklist] : []),
    `https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en/${set.id}.json`,
    `https://cdn.jsdelivr.net/gh/PokemonTCG/pokemon-tcg-data@master/cards/en/${set.id}.json`,
  ]) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(source, { signal: controller.signal });
      if (!response.ok) continue;
      const cards = await response.json();
      if (
        !Array.isArray(cards) ||
        cards.length !== set.total ||
        !cards.every(
          (card) => card.id && card.images?.large && card.images?.small,
        )
      )
        continue;
      cards.sort((a, b) =>
        a.number.localeCompare(b.number, "en", { numeric: true }),
      );
      catalog.set(set.id, cards);
      return cards;
    } catch {
      /* Try mirror. */
    } finally {
      clearTimeout(timeout);
    }
  }
  throw new Error("Card checklist unavailable");
}
function filterTypes(card) {
  const types = cardTypes(card);
  return card.supertype === "Trainer" || card.supertype === "Energy"
    ? [...types, card.supertype]
    : types;
}
function makeCard(card, set) {
  const tile = create("article", "card");
  tile.dataset.cardId = card.id;
  tile.dataset.setId = set.id;
  tile.dataset.title = card.name;
  tile.dataset.types = JSON.stringify(filterTypes(card));
  tile.dataset.rarity = card.rarity || "No rarity";
  tile.classList.toggle("is-collected", quantity(card.id) > 0);
  const artwork = button("", null, "card-art");
  artwork.setAttribute("aria-label", `View ${card.name} card details`);
  artwork.addEventListener("click", () =>
    openDetails(card, set, collectionControls),
  );
  const image = create("img");
  image.alt = card.name;
  image.loading = "lazy";
  image.decoding = "async";
  image.width = 245;
  image.height = 342;
  const placeholder = create("span", "scan-placeholder");
  placeholder.setAttribute("aria-hidden", "true");
  placeholder.append(icon("layers"));
  artwork.append(placeholder);
  artwork.classList.add("scan-loading");
  image.src = card.images.small;
  imageReady(image).then(success => {
    artwork.classList.remove("scan-loading");
    artwork.classList.add(success ? "scan-ready" : "scan-failed");
  });
  image.addEventListener(
    "error",
    () =>
      image.replaceWith(create("span", "image-missing", "Scan unavailable")),
    { once: true },
  );
  const zoom = create("span", "zoom-hint");
  zoom.append(icon("scan-search"), create("span", "", "Details"));
  artwork.append(image, zoom);
  const body = create("div", "card-body");
  const titleRow = create("div", "card-title-row");
  const nameTypes = create("span", "name-types");
  nameTypes.append(...cardTypes(card).map((type) => typeBadge(type)));
  tile.classList.toggle("no-types", !cardTypes(card).length);
  const labels = create("div", "card-labels");
  const badges = create("div", "card-meta");
  badges.append(rarityBadge(card.rarity));
  labels.append(create("h2", "", card.name), badges);
  titleRow.append(labels, nameTypes);
  const scanHeading = create("span", "scan-heading");
  const ownedBadge = create("span", "owned-badge");
  ownedBadge.setAttribute("aria-hidden", "true");
  ownedBadge.append(icon("check-bold"));
  artwork.append(ownedBadge);
  scanHeading.append(create("span", "card-number", "#" + card.number.padStart(3, "0")));
  if (view === "list") titleRow.append(scanHeading);
  else artwork.prepend(scanHeading);

  const detail = button("Card details", "scan-search", "detail-button");
  detail.addEventListener("click", () =>
    openDetails(card, set, collectionControls),
  );
  const actions = create("div", "card-actions");
  const controls = collectionControls(card, set);
  actions.append(controls, detail);
  const collect = controls.querySelector("[data-collect]");
  if (collect) {
    const quickCollect = button("", "check-bold", "owned-badge quick-collect");
    quickCollect.title = "Mark as collected";
    quickCollect.setAttribute("aria-label", `Mark ${card.name} as collected`);
    quickCollect.addEventListener("click", () => collect.click());
    tile.append(quickCollect);
  }
  body.append(titleRow);
  if (isCollection()) {
    const origin = create("a", "card-set-label", `${set.name} #${card.number}`);
    origin.href = `#${set.id}`;
    const separator = create("span", "card-meta-separator", "·");
    separator.setAttribute("aria-hidden", "true");
    badges.append(separator, origin);
  }
  badges.append(marketValue(card));
  body.append(actions);
  tile.append(artwork, body);
  function openFromCard(event) {
    if (!event.target.closest("button, a, .collection-controls, .global-card-ownership"))
      openDetails(card, set, collectionControls);
  }
  tile.addEventListener("click", event => {
    if (quantity(card.id) > 0) openFromCard(event);
  });
  tile.addEventListener("dblclick", event => {
    if (!quantity(card.id)) openFromCard(event);
  });
  return tile;
}
function orderSearchResults(grid, items) {
  items.sort((a, b) => a.relevance - b.relevance || a.index - b.index);
  items.forEach(({ node }, index) => {
    if (grid.children[index] !== node) grid.insertBefore(node, grid.children[index]);
  });
}

function filterCards() {
  const tiles = main.querySelectorAll("[data-card-id]");
  if (!main.querySelector("#empty-cards")) return;
  const rank = searchMatcher(cardSearch);
  const ordered = [];
  let visible = 0;
  const totals = { all: 0, owned: 0, missing: 0 };
  const typeCounts = new Map();
  const rarityCounts = new Map();
  const setCounts = new Map();
  const binderCounts = new Map();
  for (const tile of tiles) {
    const q = quantity(tile.dataset.cardId);
    const types = JSON.parse(tile.dataset.types);
    const relevance = rank(tile.dataset.title);
    ordered.push({ node: tile, relevance, index: Number(tile.dataset.sortIndex) });
    if (isCollection() && relevance >= 0 && (!allCardsSets.size || allCardsSets.has(tile.dataset.setId)) && (!typeFilter.size || types.some(type => typeFilter.has(type))) && (!rarityFilter.size || rarityFilter.has(tile.dataset.rarity))) {
      for (const [id, binder] of Object.entries(library))
        if ((binder.cards[tile.dataset.cardId] || 0) > (allCardsDuplicates ? 1 : 0)) binderCounts.set(id, (binderCounts.get(id) || 0) + 1);
    }
    const inCollection = isCollection();
    const scopeMatch = !inCollection || (q > 0 && (!allCardsSets.size || allCardsSets.has(tile.dataset.setId)) && (!allCardsDuplicates || q > 1));
    const searchMatch = scopeMatch && relevance >= 0;
    if (inCollection && q > 0 && (!allCardsDuplicates || q > 1) && relevance >= 0 && (!typeFilter.size || types.some(type => typeFilter.has(type))) && (!rarityFilter.size || rarityFilter.has(tile.dataset.rarity)))
      setCounts.set(tile.dataset.setId, (setCounts.get(tile.dataset.setId) || 0) + 1);
    const typeMatch = !typeFilter.size || types.some(type => typeFilter.has(type));
    const rarityMatch = !rarityFilter.size || rarityFilter.has(tile.dataset.rarity);
    const collectionMatch = activeFilter === "all" || (activeFilter === "owned" ? q > 0 : !q);
    if (searchMatch && typeMatch && rarityMatch) {
      totals.all++;
      totals[q > 0 ? "owned" : "missing"]++;
    }
    // Each facet ignores its own selection so other available choices remain clear.
    if (searchMatch && rarityMatch && collectionMatch)
      for (const type of types) typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
    if (searchMatch && typeMatch && collectionMatch)
      rarityCounts.set(tile.dataset.rarity, (rarityCounts.get(tile.dataset.rarity) || 0) + 1);
    tile.hidden = !(searchMatch && typeMatch && rarityMatch && collectionMatch);
    highlight(tile.querySelector("h2"), tile.dataset.title, cardSearch);
    if (!tile.hidden) visible++;
  }
  if (tiles.length) orderSearchResults(tiles[0].parentElement, ordered);
  for (const control of main.querySelectorAll("[data-collection-filter]"))
    control.querySelector(".option-count").textContent = totals[control.dataset.collectionFilter];
  for (const node of main.querySelectorAll("[data-facet-value]")) {
    const counts = node.dataset.facetKind === "type" ? typeCounts : node.dataset.facetKind === "set" ? setCounts : node.dataset.facetKind === "binder" ? binderCounts : rarityCounts;
    node.textContent = counts.get(node.dataset.facetValue) || 0;
  }
  const label = main.querySelector("#results-count");
  if (label)
    label.textContent = `${visible} ${visible === 1 ? "card" : "cards"}`;
  const empty = main.querySelector("#empty-cards");
  empty.hidden = visible > 0;
  if (!visible) {
    const hasQuery = Boolean(cardSearch.trim());
    const hasFilters = typeFilter.size || rarityFilter.size || activeFilter !== "all" ||
      (isCollection() && (allCardsSets.size || allCardsDuplicates || collectionBinderIds().length));
    empty.querySelector("p").textContent = hasQuery ? "No matching cards." : hasFilters ? "No cards match these filters." : "No collected cards yet.";
    const action = empty.querySelector("button");
    action.hidden = !hasQuery && !hasFilters;
    action.lastElementChild.textContent = hasQuery ? "Clear search" : "Clear filters";
  }
}
async function renderSet(set, version, allCollected = false) {
  main.style.setProperty("--set", set.color);
  const crumbs = create("nav", "set-breadcrumb");
  crumbs.setAttribute("aria-label", "Breadcrumb");
  const home = create("a", "", "Home");
  home.href = "#";
  const slash = create("span", "", "/");
  slash.setAttribute("aria-hidden", "true");
  crumbs.append(home, slash);
  if (allCollected) {
    const current = create("span", "", "All cards");
    current.setAttribute("aria-current", "page");
    crumbs.append(current);
  } else {
    const picker = button(set.name, null, "breadcrumb-picker");
    picker.setAttribute("aria-label", `Switch set, current set: ${set.name}`);
    picker.append(icon("chevron-right"));
    const panel = create("div", "breadcrumb-sets");
    const dropdown = attachDropdown(picker, panel);
    for (const item of sets) {
      const link = create("a", "breadcrumb-set", item.name);
      link.href = "#" + item.id;
      const image = logo(item);
      image.alt = "";
      link.prepend(image);
      if (item.id === set.id) link.setAttribute("aria-current", "page");
      link.addEventListener("click", dropdown.close);
      panel.append(link);
    }
    crumbs.append(picker, panel);
  }
  main.append(crumbs);
  const amount = create("span", "", "—");
  amount.dataset.ownedValue = "";
  if (allCollected) {
    const estimate = create("p", "owned-value", "Estimated value · ");
    estimate.append(amount);
    const intro = create("section", "collection-intro");
    const heading = create("h1", "", "All cards");
    heading.tabIndex = -1;
    intro.append(heading, create("p", "muted", collectionBinder() ? `Your collection in the “${library[collectionBinder()]?.name || "Selected"}” binder.` : collectionBinderIds().length ? `Your collection across ${collectionBinderIds().length} selected binders.` : "Your collected cards from all binders."));
    intro.append(estimate);
    main.append(intro);
  } else {
  const hero = create("section", "set-hero");
  const art = create("div", "set-hero-logo");
  art.append(logo(set));
  const copy = create("div");
  const title = create("h1", "", set.name);
  title.tabIndex = -1;
  const setMeta = create("div", "set-heading-meta");
  setMeta.append(create("span", "eyebrow", "THE ORIGINAL ERA"));
  const titleRow = create("div", "set-title-row");
  const valueBadge = create("div", "set-value-badge");
  const valueLabel = create("span", "set-value-label", "Est collection value");
  const [infoButton, valueTip] = settingHelp("set-value-help", "About estimated collection value",
    "Based on the TCG player market value of all cards you own in this set.");
  infoButton.replaceChildren(icon("info"));
  valueLabel.append(infoButton, valueTip);
  valueBadge.append(amount, valueLabel);
  titleRow.append(title, valueBadge);
  copy.append(setMeta, titleRow);
  const summary = create("div", "set-summary");
  const nums = create("div");
  const unique = create("strong", "", "0");
  unique.dataset.collected = "";
  const percent = create("strong", "", "0%");
  percent.dataset.percent = "";
  nums.append(
    unique,
    document.createTextNode(` / ${set.total} collected`),
    percent,
  );
  const bar = progress(0, set.total, `${set.name} collection progress`);
  bar.dataset.summaryProgress = "";
  summary.append(nums, bar);
  copy.append(summary);
  hero.append(art, copy);
  main.append(hero);
  const overview = create("section", "set-description");
  overview.append(
    create("h2", "", "About this set"),
    create("p", "", set.history),
    create("p", "set-release", `Released ${set.release}`),
  );
  hero.append(overview);
  }
  const toolbar = create("div", "toolbar");
  const searchWrap = create("div", "search-wrap");
  const search = create("input", "search");
  search.type = "search";
  search.placeholder = "Search cards…";
  search.setAttribute("aria-label", "Search cards");
  search.value = cardSearch;
  search.addEventListener("input", () => {
    cardSearch = search.value;
    filterCards();
  });
  searchWrap.append(icon("search"), search);
  const filters = create("div", "segmented");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "Collection filter");
  for (const [mode, label] of [
    ["all", "All"],
    ["owned", "Collected"],
    ["missing", "Missing"],
  ]) {
    const control = button(label);
    control.dataset.collectionFilter = mode;
    control.append(create("span", "option-count", "0"));
    control.setAttribute("aria-pressed", String(activeFilter === mode));
    control.addEventListener("click", () => {
      activeFilter = mode;
      for (const node of filters.children)
        node.setAttribute("aria-pressed", String(node === control));
      filterCards();
    });
    filters.append(control);
  }
  const views = create("div", "segmented views");
  views.setAttribute("role", "group");
  views.setAttribute("aria-label", "Card view");
  const grid = create("div", "cards");
  grid.classList.toggle("list", view === "list");
  for (const [mode, glyph] of [
    ["gallery", "grid-2x2"],
    ["list", "list"],
  ]) {
    const control = iconButton(
      mode === "gallery" ? "Gallery view" : "List view",
      glyph,
    );
    control.setAttribute("aria-pressed", String(view === mode));
    control.addEventListener("click", () => {
      view = mode;
      save();
      grid.classList.toggle("list", view === "list");
      for (const tile of grid.querySelectorAll(".card")) {
        const heading = tile.querySelector(".scan-heading");
        if (view === "list") tile.querySelector(".card-title-row").append(heading);
        else tile.querySelector(".card-art").prepend(heading);
      }
      for (const node of views.children)
        node.setAttribute("aria-pressed", String(node === control));
    });
    views.append(control);
  }
  const typeMount = create("div", "filter-mount");
  const rarityMount = create("div", "filter-mount");
  const filterRow = create("div", "toolbar-filters");
  filterRow.id = `checklist-filters-${version}`;
  if (!allCollected) filterRow.append(filters);
  filterRow.append(typeMount, rarityMount);
  let sortControl;
  if (allCollected) {
    const setControl = multiFilter("Set", sets.map(item => item.id), allCardsSets, "set", filterCards, value => sets.find(item => item.id === value)?.name || value);
    const selectedBinders = new Set(collectionBinderIds());
    const binderControl = multiFilter("Binders", Object.keys(library), selectedBinders, "binder", () => {
      const expanded = toolbar.classList.contains("filters-expanded");
      const params = new URLSearchParams();
      if (selectedBinders.size) params.set("binders", [...selectedBinders].join(","));
      history.replaceState(null, "", `#collection${params.size ? "?" + params : ""}`);
      render();
      const nextToolbar = main.querySelector(".toolbar");
      if (expanded) {
        nextToolbar.classList.add("filters-expanded");
        nextToolbar.querySelector(".mobile-filter-toggle").setAttribute("aria-expanded", "true");
      }
      main.querySelector(".binder-filter .filter-trigger").click();
    }, id => library[id]?.name || id);
    binderControl.classList.add("binder-filter");
    const duplicates = create("label", "duplicates-switch");
    const switchInput = create("input"); switchInput.type = "checkbox"; switchInput.setAttribute("role", "switch"); switchInput.checked = allCardsDuplicates;
    switchInput.addEventListener("change", () => { allCardsDuplicates = switchInput.checked; filterCards(); });
    duplicates.append(switchInput, create("span", "switch-track"), create("span", "", "Duplicates only"));
    sortControl = create("select", "collection-select collection-sort");
    sortControl.setAttribute("aria-label", "Sort cards");
    for (const [value, label] of [["name", "Name: A–Z"], ["name-desc", "Name: Z–A"], ["rarity", "Rarest first"], ["type", "Type"], ["set", "Set / card number"], ["quantity", "Most copies"]]) {
      const option = create("option", "", label); option.value = value; sortControl.append(option);
    }
    sortControl.value = allCardsSort;
    const sortWrap = create("div", "sort-control");
    const sortChevron = icon("chevron-right");
    sortChevron.classList.add("sort-chevron");
    sortWrap.append(icon("arrow-down-wide-narrow"), sortControl, sortChevron);
    filterRow.append(binderControl, setControl, sortWrap, duplicates);
  }
  const filterToggle = iconButton("Show card filters", "sliders-horizontal");
  filterToggle.classList.add("mobile-filter-toggle");
  filterToggle.setAttribute("aria-controls", filterRow.id);
  filterToggle.setAttribute("aria-expanded", "false");
  filterToggle.addEventListener("click", () => {
    const expanded = toolbar.classList.toggle("filters-expanded");
    filterToggle.setAttribute("aria-expanded", String(expanded));
    filterToggle.setAttribute("aria-label", expanded ? "Hide card filters" : "Show card filters");
  });
  toolbar.append(searchWrap, filterToggle, filterRow, views);
  const results = create("p", "results-count", "Loading checklist…");
  results.id = "results-count";
  results.setAttribute("role", "status");
  main.append(toolbar, results, grid);
  const empty = searchEmptyState("No matching cards.", "Clear search", () => {
    if (cardSearch.trim()) {
      cardSearch = search.value = "";
      filterCards();
      search.focus();
      return;
    }
    activeFilter = "all";
    typeFilter.clear();
    rarityFilter.clear();
    if (allCollected) {
      allCardsSets.clear();
      allCardsDuplicates = false;
      history.replaceState(null, "", "#collection");
    }
    render();
    main.querySelector("input.search")?.focus();
  });
  empty.id = "empty-cards";
  empty.hidden = true;
  main.append(empty);
  updateSummary();
  try {
    const cards = allCollected
      ? (await Promise.all(sets.map(loadCards))).flat()
      : await loadCards(set);
    if (version !== renderVersion) return;
    typeMount.replaceChildren(
      multiFilter(
        "Type",
        [...new Set(cards.flatMap(filterTypes))].sort(),
        typeFilter,
        "type",
        filterCards,
      ),
    );
    rarityMount.replaceChildren(
      multiFilter(
        "Rarity",
        [...new Set(cards.map((card) => card.rarity || "No rarity"))].sort(
          (a, b) =>
            Number(a === "No rarity") - Number(b === "No rarity") ||
            (rarityOrder.get(a) ?? 99) - (rarityOrder.get(b) ?? 99) ||
            a.localeCompare(b),
        ),
        rarityFilter,
        "rarity",
        filterCards,
      ),
    );
    const collectionCards = allCollected ? cards.filter(card => Object.values(library).some(binder => (binder.cards[card.id] || 0) > 0)) : cards;
    const byId = new Map(collectionCards.map(card => [card.id, card]));
    grid.replaceChildren(...collectionCards.map(card => makeCard(card, allCollected ? sets.find(item => card.id.startsWith(item.id + "-")) : set)));
    function rememberOrder() {
      Array.from(grid.children).forEach((tile, index) => { tile.dataset.sortIndex = index; });
    }
    rememberOrder();
    function sortCards() {
      const compare = (a, b) => {
        const x = byId.get(a.dataset.cardId), y = byId.get(b.dataset.cardId);
        const alpha = () => x.name.localeCompare(y.name) || x.id.localeCompare(y.id);
        if (allCardsSort === "name-desc") return -alpha();
        if (allCardsSort === "rarity") return (rarityOrder.get(y.rarity) ?? 0) - (rarityOrder.get(x.rarity) ?? 0) || alpha();
        if (allCardsSort === "type") return cardTypes(x).join().localeCompare(cardTypes(y).join()) || alpha();
        if (allCardsSort === "quantity") return quantity(y.id) - quantity(x.id) || alpha();
        if (allCardsSort === "set") return a.dataset.setId.localeCompare(b.dataset.setId) || x.number.localeCompare(y.number, "en", { numeric: true });
        return alpha();
      };
      grid.append(...[...grid.children].sort(compare));
      rememberOrder();
    }
    if (allCollected) {
      sortCards();
      sortControl.addEventListener("change", () => { allCardsSort = sortControl.value; sortCards(); filterCards(); });
    }
    filterCards();
    revealChecklist(grid);
  } catch {
    if (version !== renderVersion) return;
    results.textContent = "The card checklist couldn’t load.";
    const retry = button("Try again", "book-open");
    retry.addEventListener("click", () => render());
    grid.append(retry);
  }
}
function render(focus = false) {
  const version = ++renderVersion;
  const set = sets.find((item) => location.hash === "#" + item.id);
  document.title = set
    ? `${set.name} · PokéBinder`
    : isCollection() ? "All cards · PokéBinder" : "PokéBinder · Your collection";
  main.replaceChildren();
  main.classList.remove("page-enter");
  void main.offsetWidth;
  main.classList.add("page-enter");
  updateProfile();
  const showChooser = (!activeBinderId && !set && !isCollection()) || location.hash === "#binders";
  const activePage = isCollection() ? "#collection" : showChooser ? "#binders" : "";
  for (const link of document.querySelectorAll(".primary-nav a")) {
    if (isSignedIn() && link.hash === activePage) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (!isSignedIn()) {
    openSignIn();
    return;
  }
  const scopedBinder = isCollection() && collectionBinder();
  if (scopedBinder && library[scopedBinder]) {
    activeBinderId = scopedBinder;
    ({ name, cards: quantities } = localBinder(library[scopedBinder]));
    updateProfile();
  }
  if (showChooser) renderChooser();
  else if (isCollection()) {
    activeFilter = "all";
    renderSet({ name: "All my cards", color: "#6355e8" }, version, true);
  }
  else if (set) renderSet(set, version);
  else renderHome();
  if (focus) {
    main.querySelector("h1").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
const binderTrigger = document.querySelector("#binders");
const binderPanel = document.querySelector("#binder-dropdown");
const binderDropdown = attachDropdown(binderTrigger, binderPanel);
const accountDropdown = attachDropdown(
  document.querySelector("#account"),
  document.querySelector("#account-dropdown"),
);
document.querySelector("#account-signout").prepend(icon("log-out"));
function updateAccount(user) {
  accountDropdown.close();
  const display =
    user?.displayName?.trim() || user?.email?.split("@")[0] || "Account";
  const avatar = document.querySelector("#account");
  avatar.textContent = display[0].toUpperCase();
  avatar.setAttribute("aria-label", `Account options for ${display}`);
  const details = document.querySelector("#account-details");
  details.replaceChildren(create("strong", "", display));
  if (user?.email) details.append(create("span", "", user.email));
}

const closeProfile = document.querySelector("#close-profile");
closeProfile.append(icon("x"));
closeProfile.addEventListener("click", () => closeDialog(profileDialog));
const moreTrigger = document.querySelector("#binder-more");
moreTrigger.append(icon("ellipsis"));
const binderMoreDropdown = attachDropdown(
  moreTrigger,
  document.querySelector("#binder-more-panel"),
);
let deletingId;
let managingId;
function openNewBinder() {
  binderDropdown.close();
  if (!isSignedIn()) {
    openSignIn();
    return;
  }
  if (busy) return;
  document.querySelector("#new-binder-dialog").showModal();
}
function settingHelp(id, label, description) {
  const help = button("", null, "setting-help");
  help.textContent = "i";
  help.setAttribute("aria-label", label);
  help.setAttribute("aria-describedby", id);
  const tip = create("span", "setting-tip", description);
  tip.id = id;
  tip.setAttribute("role", "tooltip");
  help.onclick = () => help.focus();
  help.onkeydown = event => {
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      help.classList.add("dismissed");
    }
  };
  help.onpointerenter = help.onfocus = () => help.classList.remove("dismissed");
  return [help, tip];
}
function openManageBinder(id = activeBinderId) {
  binderDropdown.close();
  binderMoreDropdown.close();
  if (typeof id !== "string") id = activeBinderId;
  if (!isSignedIn() || !library[id] || busy) return;
  managingId = id;
  const goals = document.querySelector("#binder-goals");
  const goalsLegend = create("legend", "", "Set completion goal ");
  goalsLegend.append(create("span", "legend-note", "(optional)"),
    ...settingHelp("goal-help", "About set completion goals", "Track progress toward completing these sets on your binder’s home page. Leave all sets unchecked to see a breakdown of your cards instead."));
  goals.replaceChildren(goalsLegend);
  for (const set of sets) {
    const label = create("label");
    const check = create("input");
    check.type = "checkbox";
    check.value = set.id;
    check.checked = library[id].goalSets?.includes(set.id);
    label.append(check, set.name);
    goals.append(label);
  }
  const stats = document.querySelector("#binder-stats");
  const statsLegend = create("legend", "", "Summary stats ");
  statsLegend.append(create("span", "legend-note", "· choose three"),
    ...settingHelp("stats-help", "About summary stats", "Choose the three stats shown at the top of this binder’s home page. Uncheck one to make room for another."));
  stats.replaceChildren(statsLegend);
  const submit = profileDialog.querySelector("[type=submit]");
  function checkSelection() {
    const selected = stats.querySelectorAll("input:checked").length;
    for (const input of stats.querySelectorAll("input")) input.disabled = !input.checked && selected === 3;
    submit.disabled = selected !== 3;
  }
  for (const [key, text] of Object.entries(statLabels)) {
    const label = create("label");
    const input = create("input");
    input.type = "checkbox";
    input.value = key;
    input.checked = (library[id].summaryStats || defaultStats).includes(key);
    input.onchange = checkSelection;
    label.append(input, text);
    stats.append(label);
  }
  checkSelection();
  username.value = library[id].name;
  username.setCustomValidity("");
  for (const input of document.querySelectorAll(
    'input[name="edit-binder-color"]',
  ))
    input.checked = input.value === library[id].color;
  profileDialog.showModal();
}
function updateProfile() {
  const current = library[activeBinderId];
  catalogSearch.setAvailable(isSignedIn() && !busy);
  profile.hidden = true;
  binderTrigger.hidden = !isSignedIn();
  binderTrigger.replaceChildren(icon(current?.icon || "book-open"));
  binderTrigger.setAttribute("aria-label", current ? `Switch binder (current: ${current.name})` : "Switch binder");
  binderPanel.replaceChildren(create("p", "dropdown-heading", "YOUR BINDERS"));
  for (const [id, binder] of Object.entries(library)) {
    const group = create("div", "binder-switch-group");
    const row = button(binder.name, binder.icon, "binder-switch-row");
    row.style.setProperty("--binder-color", binder.color);
    if (id === activeBinderId) row.setAttribute("aria-current", "true");
    row.addEventListener("click", () => {
      binderDropdown.close();
      chooseBinder(id);
    });
    const manage = iconButton(`Manage binder "${binder.name}"`, "settings");
    manage.classList.add("binder-row-manage");
    manage.addEventListener("click", () => openManageBinder(id));
    group.append(row, manage);
    binderPanel.append(group);
  }
  const actions = create("div", "binder-dropdown-actions");
  const all = button("All binders", "layers");
  all.addEventListener("click", () => {
    binderDropdown.close();
    navigateToBinders();
  });
  actions.append(all);
  binderPanel.append(actions);
}
profile.addEventListener("click", openManageBinder);
username.addEventListener("input", () => username.setCustomValidity(""));
document
  .querySelector("#cancel-profile")
  .addEventListener("click", () => closeDialog(profileDialog));
document
  .querySelector("#profile-form")
  .addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !isSignedIn() || !library[managingId]) return;
    const entered = username.value.trim();
    if (!entered) {
      username.setCustomValidity("Enter a binder name.");
      username.reportValidity();
      return;
    }
    const id = managingId;
    const change = {
      name: entered,
      summaryStats: [...document.querySelectorAll("#binder-stats input:checked")].map(input => input.value),
      goalSets: [...document.querySelectorAll("#binder-goals input:checked")].map(input => input.value),
      color: document.querySelector('input[name="edit-binder-color"]:checked')
        .value,
    };
    if (change.summaryStats.length !== 3) return;
    const owner = accountId;
    closeDialog(profileDialog);
    try {
      await syncChange(id, change);
      if (owner !== accountId || !library[id]) return;
      library[id] = { ...library[id], ...change };
      if (id === activeBinderId) name = entered;
      announcement.textContent = "Binder updated.";
      updateProfile();
      if (!main.querySelector(".cards")) render();
    } catch (error) {
      if (owner === accountId) notify(error.code === "permission-denied"
        ? "Binder settings couldn’t save. The Firestore rules must allow binder goals and summary stats."
        : "Binder settings couldn’t save. Check your connection and try again.");
    }
  });
function navigateToBinders() {
  // Avoid native anchor scrolling to the header button whose ID is "binders".
  if (location.hash !== "#binders") history.pushState(null, "", "#binders");
  render(true);
}
document.querySelector('.primary-nav a[href="#binders"]').addEventListener("click", event => {
  event.preventDefault();
  navigateToBinders();
});
window.addEventListener("hashchange", () => {
  closeDialog(document.querySelector("#card-dialog"));
  activeFilter = "all";
  cardSearch = "";
  typeFilter.clear();
  rarityFilter.clear();
  render(true);
});
setupPreferences();
function applyLibrary(data) {
  library = Object.fromEntries(
    Object.entries(data).map(([id, binder]) => [id, localBinder(binder)]),
  );
  catalogSearch.refresh();
  if (!activeBinderId && accountId && location.hash !== "#binders") {
    try {
      const last = localStorage.getItem(`pokebinder.active.${accountId}`);
      if (last && library[last]) activeBinderId = last;
    } catch {}
  }
  if (activeBinderId && library[activeBinderId]) {
    ({ name, cards: quantities } = library[activeBinderId]);
    updateProfile();
    if (isCollection() && main.querySelector(".cards") && Object.values(library).some(binder =>
      Object.entries(binder.cards).some(([id, copies]) => copies > 0 && !main.querySelector(`[data-card-id="${id}"]`)))) {
      render();
    } else if (main.querySelector(".cards")) {
      for (const controls of document.querySelectorAll("[data-controls]"))
        refreshControls(controls);
      for (const tile of main.querySelectorAll("[data-card-id]"))
        tile.classList.toggle(
          "is-collected",
          quantity(tile.dataset.cardId) > 0,
        );
      updateSummary();
      filterCards();
    } else render();
  } else {
    activeBinderId = null;
    name = "";
    quantities = {};
    render();
  }
}

document
  .querySelector("#cancel-binder")
  .addEventListener("click", () =>
    closeDialog(document.querySelector("#new-binder-dialog")),
  );
document
  .querySelector("#new-binder-form")
  .addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !isSignedIn()) {
      openSignIn();
      return;
    }
    const input = document.querySelector("#binder-name");
    const binderName = input.value.trim();
    input.setCustomValidity(binderName ? "" : "Enter a binder name.");
    if (!binderName) {
      input.reportValidity();
      return;
    }
    const id = "binder-" + crypto.randomUUID();
    const binder = {
      name: binderName,
      cards: {},
      color: document.querySelector('input[name="binder-color"]:checked').value,
      icon: document.querySelector('input[name="binder-icon"]:checked').value,
    };
    const submit = event.submitter;
    submit.disabled = true;
    try {
      await syncChange(id, binder);
      library[id] = binder;
      closeDialog(document.querySelector("#new-binder-dialog"));
      event.target.reset();
      chooseBinder(id);
    } catch {
      notify(
        "Couldn’t create the synced binder. Check your connection and try again.",
      );
    } finally {
      submit.disabled = false;
    }
  });
document
  .querySelector("#binder-name")
  .addEventListener("input", (event) => event.target.setCustomValidity(""));
const catalogSearch = setupCatalogSearch({
  logo,
  sets, loadCards, catalog,
  getBinders: () => library,
  currentBinder: () => activeBinderId,
  openCard: (card, set) => openDetails(card, set, collectionControls),
  refreshControls,
  searchControls: (card, binderId) => quantityControls(card, binderId || "", next => {
    if (!library[binderId] || busy) return;
    syncChange(binderId, { cards: { [card.id]: next } }).catch(() =>
      notify("Couldn’t update the card quantity. Check your connection and try again."));
  }),
});
updateProfile();
render();
connectAccount({
  readLocalLibrary: () => guestLibrary,
  applyLibrary,
  accountChanged(user) {
    accountId = user?.uid || null;
    updateAccount(user);
    document.querySelector("#binder-undo").hidden = true;
    closeDialog(document.querySelector("#delete-binder-dialog"));
    activeBinderId = null;
    name = "";
    quantities = {};
    updateProfile();
  },
  restoreLocal() {
    notify("");
    activeBinderId = null;
    library = {};
    render();
    openSignIn();
  },
  notify,
  setBusy(value) {
    busy = value;
    catalogSearch.setAvailable(isSignedIn() && !busy);
    main.inert = value;
    profile.disabled = value;
    document.querySelector("#binders").disabled = value;
    closeDialog(document.querySelector("#card-dialog"));
    closeDialog(profileDialog);
    closeDialog(document.querySelector("#new-binder-dialog"));
    closeDialog(document.querySelector("#delete-binder-dialog"));
    main.setAttribute("aria-busy", String(value));
    for (const controls of document.querySelectorAll("[data-controls]"))
      refreshControls(controls);
  },
});

for (const [mount, groupName] of [
  ["binder-colors", "binder-color"],
  ["edit-binder-colors", "edit-binder-color"],
]) {
  for (const [index, color] of binderColors.entries()) {
    const label = create("label", "color-choice");
    label.style.setProperty("--choice-color", color);
    const input = create("input");
    input.type = "radio";
    input.name = groupName;
    input.value = color;
    input.checked = index === 0;
    const colorName = [
      "Violet",
      "Pink",
      "Orange",
      "Gold",
      "Green",
      "Blue",
      "Teal",
      "Plum",
      "Rose",
      "Slate",
    ][index];
    input.setAttribute("aria-label", colorName);
    label.title = colorName;
    label.append(input, create("span", "color-swatch"));
    document.querySelector("#" + mount).append(label);
  }
}
for (const [index, glyph] of binderIcons.entries()) {
  const label = create("label", "icon-choice");
  const input = create("input");
  input.type = "radio";
  input.name = "binder-icon";
  input.value = glyph;
  input.checked = index === 0;
  input.setAttribute(
    "aria-label",
    ["Book", "Stack", "Sparkles", "Grid"][index],
  );
  label.append(input, icon(glyph));
  document.querySelector("#binder-icons").append(label);
}
function confirmDeleteBinder(id) {
  if (!isSignedIn() || !library[id] || busy) return;
  binderMoreDropdown.close();
  deletingId = id;
  document.querySelector("#delete-binder-description").textContent =
    `Remove “${library[id].name}” from your binders? You can undo this after deleting.`;
  closeDialog(profileDialog);
  document.querySelector("#delete-binder-dialog").showModal();
}
const deleteButton = button("Delete binder", "x", "delete-binder-link");
deleteButton.addEventListener("click", () => confirmDeleteBinder(managingId));
document.querySelector("#binder-more-panel").append(deleteButton);
document
  .querySelector("#cancel-delete-binder")
  .addEventListener("click", () =>
    closeDialog(document.querySelector("#delete-binder-dialog")),
  );
document
  .querySelector("#delete-binder-form")
  .addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isSignedIn() || busy || !deletingId) return;
    const id = deletingId;
    const binder = library[id];
    if (!binder) return;
    const submit = event.submitter;
    submit.disabled = true;
    try {
      await syncChange(id, { deleted: true });
      delete library[id];
      activeBinderId = null;
      name = "";
      quantities = {};
      closeDialog(document.querySelector("#delete-binder-dialog"));
      location.hash = "#binders";
      render(true);
      const notice = document.querySelector("#binder-undo");
      const undo = button("Undo");
      notice.replaceChildren(
        create("span", "", `“${binder.name}” deleted.`),
        undo,
      );
      notice.hidden = false;
      undo.addEventListener("click", async () => {
        undo.disabled = true;
        try {
          await syncChange(id, { deleted: false });
          library[id] = binder;
          notice.hidden = true;
          render(true);
        } catch {
          undo.disabled = false;
          notify("Couldn’t restore this binder. Try again.");
        }
      });
    } catch {
      notify("Couldn’t delete this binder. Please try again.");
    } finally {
      submit.disabled = false;
    }
  });
