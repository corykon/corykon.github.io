export function create(tag, className = "", text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
export function icon(name) {
  const node = create("span", "icon");
  node.style.setProperty("--icon", `url("assets/icons/${name}.svg")`);
  node.setAttribute("aria-hidden", "true");
  return node;
}
export function button(label, glyph, className = "") {
  const node = create("button", className);
  node.type = "button";
  if (glyph) node.append(icon(glyph));
  if (label) node.append(create("span", "", label));
  return node;
}
export function searchEmptyState(message, actionLabel, onClear) {
  const panel = create("div", "search-empty");
  const action = button(actionLabel, "rotate-ccw", "empty-reset");
  action.addEventListener("click", onClear);
  panel.append(icon("inbox"), create("p", "", message), action);
  return panel;
}
export function iconButton(label, glyph) {
  const node = button("", glyph, "icon-button");
  node.setAttribute("aria-label", label);
  node.title = label;
  return node;
}
const colors = {
  grass: "#40994d",
  fire: "#d94827",
  water: "#287dc3",
  electric: "#b58a00",
  psychic: "#cb4779",
  fighting: "#b15a30",
  normal: "#7d7c91",
  poison: "#9857bd",
  flying: "#7889c5",
  bug: "#809826",
  ground: "#ad793d",
  rock: "#94834a",
  ice: "#399dba",
  ghost: "#6d5d9c",
  dragon: "#5860c7",
  dark: "#53556a",
  steel: "#587f8c",
  fairy: "#c35d9b",
};
export function typeBadge(type, withName = false) {
  const key =
    {
      Lightning: "electric",
      Colorless: "normal",
      Metal: "steel",
      Darkness: "dark",
    }[type] || type.toLowerCase();
  const badge = create("span", "type-badge");
  badge.style.setProperty("--type", colors[key] || "#737787");
  badge.title = type;
  const circle = create("span", "type-circle");
  circle.dataset.type = key;
  if (type === "Trainer" || type === "Energy") {
    circle.textContent = type[0];
    circle.setAttribute("aria-hidden", "true");
  } else {
    const image = create("img");
    image.src = `assets/types/${key}.svg`;
    image.alt = withName ? "" : type;
    circle.append(image);
  }
  badge.append(circle);
  if (withName) badge.append(create("span", "", type));
  return badge;
}
export function cardTypes(card) {
  if (card.types?.length) return card.types;
  if (card.supertype === "Energy") {
    const match = card.name.match(
      /(Grass|Fire|Water|Lightning|Psychic|Fighting|Colorless|Metal|Darkness) Energy$/,
    );
    if (match) return [match[1]];
  }
  return [];
}
export function rarityBadge(rarity = "No rarity") {
  const badge = create("span", "rarity");
  const symbol =
    rarity === "Common"
      ? "●"
      : rarity === "Uncommon"
        ? "◆"
        : rarity.includes("Rare")
          ? "★"
          : "—";
  const mark = create(
    "span",
    rarity.includes("Holo") ? "rarity-symbol holo" : "rarity-symbol",
    symbol,
  );
  if (rarity === "Common" || rarity === "Uncommon") {
    mark.classList.add("rarity-basic");
    mark.classList.toggle("rarity-diamond", rarity === "Uncommon");
    mark.replaceChildren(create("span", "", symbol));
  }
  mark.setAttribute("aria-hidden", "true");
  badge.append(mark, create("span", "", rarity));
  return badge;
}
function stored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function persist(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* Preferences still work for this visit. */
  }
}
let cry;
const cryCache = new Map();
export function preloadCry(url) {
  if (!url) return null;
  if (!cryCache.has(url)) {
    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = 0.35;
    audio.src = url;
    audio.load();
    cryCache.set(url, audio);
    if (cryCache.size > 8) cryCache.delete(cryCache.keys().next().value);
  }
  return cryCache.get(url);
}
export function stopCry() {
  cry?.pause();
  cry = null;
}
export async function playCry(url) {
  stopCry();
  cry = preloadCry(url);
  if (!cry) throw new Error("No cry is available for this Pokémon.");
  cry.currentTime = 0;
  try {
    await cry.play();
  } catch {
    throw new Error("The cry couldn’t play. Please try again.");
  }
}
export async function closeDialog(dialog) {
  if (!dialog.open || dialog.hasAttribute("data-closing")) return;
  if (!matchMedia("(max-width: 600px)").matches) {
    dialog.close();
    return;
  }
  dialog.setAttribute("data-closing", "");
  // Keep the native modal in the top layer until its sheet has slid away.
  const animations = dialog.getAnimations();
  await Promise.allSettled(animations.map(animation => animation.finished));
  dialog.close();
  dialog.removeAttribute("data-closing");
}
export function setupPreferences() {
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("cancel", event => {
      event.preventDefault();
      closeDialog(dialog);
    });
  }
  const theme = document.querySelector("#theme");
  const meta = document.querySelector('meta[name="color-scheme"]');
  const system = matchMedia("(prefers-color-scheme: dark)");
  function refreshTheme() {
    const dark =
      meta.content === "dark" ||
      (meta.content === "light dark" && system.matches);
    theme.replaceChildren(icon(dark ? "sun" : "moon"));
    theme.dataset.tooltip = dark ? "Light mode" : "Dark mode";
    theme.setAttribute(
      "aria-label",
      dark ? "Switch to light mode" : "Switch to dark mode",
    );
    document.querySelector('meta[name="theme-color"]').content = dark
      ? "#101017"
      : "#f7f8fc";
  }
  theme.addEventListener("click", () => {
    const dark =
      meta.content === "dark" ||
      (meta.content === "light dark" && system.matches);
    const target = dark ? "light" : "dark";
    const setting =
      target === (system.matches ? "dark" : "light") ? null : target;
    persist("pokebinder.theme", setting);
    meta.content = setting || "light dark";
    refreshTheme();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === "pokebinder.theme") {
      meta.content = ["light", "dark"].includes(event.newValue)
        ? event.newValue
        : "light dark";
      refreshTheme();
    }
  });
  system.addEventListener("change", refreshTheme);
  refreshTheme();
}
