import { marketValue } from "./market.js";
import {
  create,
  icon,
  iconButton,
  button,
  typeBadge,
  rarityBadge,
  cardTypes,
  playCry,
  preloadCry,
  stopCry,
  closeDialog,
} from "./ui.js";
const dialog = document.querySelector("#card-dialog");
const cache = new Map();
let version = 0;
let controller;
dialog.addEventListener("close", () => {
  version++;
  controller?.abort();
  stopCry();
});
async function json(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Unavailable");
  return response.json();
}
function section(title, text) {
  const node = create("section", "detail-section");
  node.append(create("h2", "", title));
  if (text) node.append(create("p", "", text));
  return node;
}
function facts(items) {
  const list = create("dl", "facts");
  for (const [key, value] of items) {
    const pair = create("div");
    const definition = create("dd");
    definition.append(value);
    pair.append(create("dt", "", key), definition);
    list.append(pair);
  }
  return list;
}
export function openDetails(card, set, collectionControls) {
  const request = ++version;
  controller?.abort();
  controller = new AbortController();
  stopCry();
  dialog.replaceChildren();
  const close = iconButton("Close card details", "x");
  close.classList.add("dialog-close");
  close.autofocus = true;
  close.addEventListener("click", () => closeDialog(dialog));
  const layout = create("div", "detail-layout");
  const artwork = create("div", "detail-artwork");
  const image = create("img", "detail-scan-high");
  image.alt = `${card.name}, ${set.name} card ${card.number}`;
  image.decoding = "async";
  image.fetchPriority = "high";
  const preview = create("img", "detail-scan-preview");
  preview.alt = "";
  preview.setAttribute("aria-hidden", "true");
  const front = create("span", "card-face card-front progressive-scan");
  const placeholder = create("span", "detail-scan-placeholder");
  placeholder.setAttribute("aria-hidden", "true");
  placeholder.append(icon("layers"));
  front.append(placeholder, preview, image);
  function revealPreview() {
    if (preview.naturalWidth) front.classList.add("preview-ready");
  }
  preview.addEventListener("load", revealPreview, { once: true });
  preview.src = card.images.small;
  if (preview.complete) revealPreview();
  image.addEventListener("load", async () => {
    try { await image.decode(); } catch { /* A loaded scan can still be displayed. */ }
    if (image.naturalWidth) front.classList.add("high-ready");
  }, { once: true });
  image.addEventListener("error", () => {
    if (!preview.naturalWidth) placeholder.title = "Waiting for card preview";
  }, { once: true });
  image.src = card.images.large || card.images.small;
  const zoom = create("a", "art-link", "Open full-size scan");
  zoom.href = card.images.large;
  zoom.target = "_blank";
  zoom.rel = "noopener";
  zoom.append(icon("arrow-up-right"));
  const flip = button("", null, "card-flip");
  flip.setAttribute("aria-label", `Show back of ${card.name} card`);
  flip.setAttribute("aria-pressed", "false");
  const rotor = create("span", "card-flip-rotor");

  const back = create("img", "card-face card-back");
  back.src = "assets/card-back.jpg";
  back.alt = "Pokémon card back";
  back.setAttribute("aria-hidden", "true");
  rotor.append(front, back);
  flip.append(rotor);
  const scanMenu = create("div", "scan-menu");
  scanMenu.popover = "auto";
  scanMenu.append(zoom);
  flip.title = "Click to flip. Press and hold for scan options.";
  let holdTimer, startX, startY, held = false;
  const cancelHold = () => clearTimeout(holdTimer);
  function showScanMenu() {
    cancelHold();
    if (!flip.isConnected || !dialog.open) return;
    held = true;
    const rect = flip.getBoundingClientRect();
    scanMenu.style.left = `${rect.left + rect.width / 2}px`;
    scanMenu.style.top = `${rect.top + rect.height / 2}px`;
    scanMenu.showPopover();
    zoom.focus({ preventScroll: true });
  }
  flip.addEventListener("pointerdown", event => {
    held = false;
    if (event.button !== 0 || !event.isPrimary) return;
    startX = event.clientX;
    startY = event.clientY;
    holdTimer = setTimeout(showScanMenu, 500);
  });
  flip.addEventListener("pointermove", event => {
    if (Math.hypot(event.clientX - startX, event.clientY - startY) > 8) cancelHold();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) flip.addEventListener(type, cancelHold);
  flip.addEventListener("contextmenu", event => { event.preventDefault(); showScanMenu(); });
  flip.addEventListener("keydown", event => {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      showScanMenu();
    }
  });
  flip.addEventListener("click", event => {
    if (held && event.detail) return;
    const flipped = flip.getAttribute("aria-pressed") !== "true";
    flip.setAttribute("aria-pressed", String(flipped));
    flip.setAttribute(
      "aria-label",
      flipped
        ? `Show front of ${card.name} card`
        : `Show back of ${card.name} card`,
    );
    front.setAttribute("aria-hidden", String(flipped));
    back.setAttribute("aria-hidden", String(!flipped));
  });
  const artworkInner = create("div", "detail-artwork-inner");
  artworkInner.append(flip, scanMenu);
  artwork.append(artworkInner);
  const copy = create("div", "detail-copy");
  const title = create("h1", "", card.name);
  title.id = "card-title";
  const badges = create("div", "badges");
  badges.append(rarityBadge(card.rarity));
  const titleRow = create("div", "detail-name-row");
  const titleTypes = create("span", "name-types");
  titleTypes.append(...cardTypes(card).map((type) => typeBadge(type)));
  titleRow.append(titleTypes, title);
  const controls = collectionControls(card, set);
  const metadata = create("div", "detail-header-meta");
  metadata.append(badges);
  if (controls.classList.contains("global-card-ownership")) metadata.append(controls);
  const setLabel = create("p", "eyebrow");
  const setLink = create("a", "detail-set-link", set.name);
  setLink.href = `#${set.id}`;
  setLink.addEventListener("click", event => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) closeDialog(dialog);
  });
  setLabel.append(setLink, ` · #${card.number} / ${set.total}`);
  copy.append(setLabel, titleRow, metadata);
  if (!controls.classList.contains("global-card-ownership")) copy.append(controls);
  const tabs = create("div", "detail-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Card information");
  const panels = create("div", "detail-panels");
  const entries = ["Card details", "Pokédex"].map((label, index) => {
    const tab = button(label);
    tab.id = `card-tab-${index}`;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(index === 0));
    tab.tabIndex = index === 0 ? 0 : -1;
    const panel = create("div", "detail-panel");
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    panel.tabIndex = 0;
    panel.hidden = index !== 0;
    tabs.append(tab);
    panels.append(panel);
    return { tab, panel };
  });
  function selectTab(index) {
    entries.forEach(({ tab, panel }, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panel.hidden = i !== index;
    });
    if (index !== 1) stopCry();
  }
  entries.forEach(({ tab }, index) => {
    tab.addEventListener("click", () => selectTab(index));
    tab.addEventListener("keydown", (event) => {
      const next =
        event.key === "ArrowRight"
          ? (index + 1) % 2
          : event.key === "ArrowLeft"
            ? (index + 1) % 2
            : event.key === "Home"
              ? 0
              : event.key === "End"
                ? 1
                : -1;
      if (next < 0) return;
      event.preventDefault();
      selectTab(next);
      entries[next].tab.focus();
    });
  });
  copy.append(tabs, panels);
  const cardDetails = section("Card information");
  cardDetails.append(
    facts([
      ["Card type", [card.supertype, ...(card.subtypes || [])].join(" · ")],
      ["Rarity", card.rarity || "No rarity"],
      ...(card.evolvesFrom ? [["Evolves from", card.evolvesFrom]] : []),
      ["Illustrated by", card.artist || "Not credited"],
      ...(card.hp ? [["Hit points", card.hp + " HP"]] : []),
      ...(card.level ? [["Level", card.level]] : []),
    ]),
  );
  const marketPanel = create("section", "market-panel");
  marketPanel.append(create("h3", "", "Market value"), marketValue(card, true));
  cardDetails.append(marketPanel);
  if (card.supertype === "Pokémon") {
    const combat = create("div", "combat-facts");
    for (const [label, values] of [
      ["Weakness", card.weaknesses],
      ["Resistance", card.resistances],
    ]) {
      const item = create("div");
      item.append(create("h3", "", label));
      if (!values?.length) item.append(create("span", "combat-value muted", "None"));
      else
        for (const value of values) {
          const badge = create("div", "combat-value");
          badge.append(
            typeBadge(value.type, true),
            create("strong", "", value.value),
          );
          item.append(badge);
        }
      combat.append(item);
    }
    const retreat = create("div");
    retreat.append(create("h3", "", "Retreat cost"));
    const costs = create("div", "energy-cost");
    costs.append(...(card.retreatCost || []).map((type) => typeBadge(type)));
    if (!card.retreatCost?.length)
      costs.append(create("span", "muted", "Free retreat"));
    retreat.append(costs);
    combat.append(retreat);
    cardDetails.append(combat);
  }
  entries[0].panel.append(cardDetails);
  if (card.attacks?.length || card.rules?.length || card.abilities?.length) {
    const moves = section("On the card");
    for (const ability of card.abilities || []) {
      const row = create("div", "move");
      row.append(
        create("p", "move-kind", ability.type || "Special ability"),
        create("strong", "", ability.name),
        create("p", "", ability.text),
      );
      moves.append(row);
    }
    for (const attack of card.attacks || []) {
      const row = create("div", "move");
      row.append(create("p", "move-kind", "Attack"));
      const label = create("div", "move-title");
      label.append(
        create("strong", "", attack.name),
        create(
          "span",
          "",
          attack.damage ? attack.damage + " damage" : "No damage",
        ),
      );
      const costs = create("span", "energy-cost");
      costs.append(...(attack.cost || []).map((type) => typeBadge(type)));
      row.append(label, costs);
      if (attack.text) row.append(create("p", "", attack.text));
      moves.append(row);
    }
    if (card.rules?.length)
      moves.append(create("p", "move-kind", "Card rules"));
    for (const rule of card.rules || []) moves.append(create("p", "", rule));
    entries[0].panel.append(moves);
  }
  const dex = section("From the Pokédex");
  entries[1].panel.append(dex);
  layout.append(artwork, copy);
  const scroll = create("div", "detail-scroll");
  scroll.append(close, layout);
  dialog.append(scroll);
  if (!dialog.open) dialog.showModal();
  const id = card.nationalPokedexNumbers?.[0];
  if (!id || card.supertype !== "Pokémon") {
    dex.append(
      create(
        "p",
        "muted",
        "Trainer and Energy cards support your team. There’s no Pokémon species entry for this card.",
      ),
    );
    return;
  }
  async function load() {
    dex.replaceChildren(
      create("h2", "", "From the Pokédex"),
      create("p", "muted", "Opening the Pokédex…"),
    );
    const timer = setTimeout(() => controller?.abort(), 12000);
    try {
      let data = cache.get(id);
      if (!data) {
        const signal = controller.signal;
        const [pokemon, species] = await Promise.all([
          json(`https://pokeapi.co/api/v2/pokemon/${id}/`, signal).then(pokemon => {
            if (request === version) preloadCry(pokemon.cries?.legacy || pokemon.cries?.latest);
            return pokemon;
          }),
          json(`https://pokeapi.co/api/v2/pokemon-species/${id}/`, signal),
        ]);
        data = { pokemon, species };
        cache.set(id, data);
      }
      if (request !== version || !dialog.open) return;
      const { pokemon, species } = data;
      preloadCry(pokemon.cries?.legacy || pokemon.cries?.latest);
      const genus =
        species.genera.find((item) => item.language.name === "en")?.genus ||
        "Pokémon";
      dex.replaceChildren(
        create("p", "eyebrow", `POKÉDEX #${String(id).padStart(3, "0")}`),
        create("h2", "", genus),
      );
      const hero = create("div", "dex-hero");
      const sprite = create("img");
      sprite.src =
        pokemon.sprites.other?.["official-artwork"]?.front_default ||
        pokemon.sprites.front_default;
      sprite.alt = card.name;
      sprite.width = 160;
      sprite.height = 160;
      const bio = create("div");
      const description =
        species.flavor_text_entries.find(
          (entry) =>
            entry.language.name === "en" &&
            ["red", "blue", "yellow"].includes(entry.version.name),
        ) ||
        species.flavor_text_entries.find(
          (entry) => entry.language.name === "en",
        );
      bio.append(
        create(
          "p",
          "",
          description?.flavor_text.replace(/[\n\f\u00ad]/g, " ") ||
            "No description available.",
        ),
      );
      const types = create("div", "badges");
      types.append(
        ...pokemon.types.map(({ type }) =>
          typeBadge(type.name[0].toUpperCase() + type.name.slice(1), true),
        ),
      );
      bio.append(types);
      const pokemonButton = button("", null, "pokemon-cry");
      pokemonButton.append(sprite);
      pokemonButton.setAttribute(
        "aria-label",
        `Play ${card.name}’s original cry`,
      );
      pokemonButton.title = "Click to hear the original cry";
      hero.append(pokemonButton, bio);
      dex.append(hero);
      dex.append(
        facts([
          ["Height", `${pokemon.height / 10} m`],
          ["Weight", `${pokemon.weight / 10} kg`],
          ["Habitat", species.habitat?.name || "Unknown"],
          [
            "Generation",
            species.generation.name.replace("generation-", "").toUpperCase(),
          ],
          [
            "Abilities",
            pokemon.abilities
              .map(({ ability }) => ability.name.replaceAll("-", " "))
              .join(", "),
          ],
          ["Growth rate", species.growth_rate.name.replaceAll("-", " ")],
          ["Capture rate", String(species.capture_rate)],
          [
            "Egg groups",
            species.egg_groups
              .map((group) => group.name.replaceAll("-", " "))
              .join(", "),
          ],
        ]),
      );
      const cryURL = pokemon.cries?.legacy || pokemon.cries?.latest;
      pokemonButton.disabled = !cryURL;
      const cryButton = button("Play original cry", "volume-2", "cry-button");
      cryButton.disabled = !cryURL;
      const cryStatus = create("p", "muted");
      cryStatus.setAttribute("role", "status");
      cryStatus.hidden = true;
      async function hearCry() {
        pokemonButton.classList.remove("cry-playing");
        void pokemonButton.offsetWidth;
        pokemonButton.classList.add("cry-playing");
        try {
          await playCry(cryURL);
          cryStatus.textContent = "";
          cryStatus.hidden = true;
        } catch (error) {
          cryStatus.textContent = error.message;
          cryStatus.hidden = false;
        }
      }
      pokemonButton.addEventListener("click", hearCry);
      cryButton.addEventListener("click", hearCry);
      pokemonButton.addEventListener("animationend", () =>
        pokemonButton.classList.remove("cry-playing"),
      );
      dex.append(cryButton, cryStatus, create("h3", "", "Base stats"));
      const stats = create("div", "dex-stats");
      for (const stat of pokemon.stats) {
        const row = create("div", "stat");
        const bar = create("progress");
        bar.max = 255;
        bar.value = stat.base_stat;
        bar.setAttribute("aria-label", stat.stat.name);
        row.append(
          create("span", "", stat.stat.name.replaceAll("-", " ")),
          create("strong", "", stat.base_stat),
          bar,
        );
        stats.append(row);
      }
      const source = create("a", "source-link", "Pokémon facts from PokéAPI");
      source.href = `https://pokeapi.co/api/v2/pokemon-species/${id}/`;
      source.target = "_blank";
      source.rel = "noopener";
      dex.append(stats, source);
    } catch {
      if (request !== version || !dialog.open) return;
      const retry = button("Retry Pokédex", "book-open");
      retry.addEventListener("click", () => {
        controller = new AbortController();
        load();
      });
      dex.replaceChildren(
        create("h2", "", "From the Pokédex"),
        create(
          "p",
          "muted",
          "The Pokédex couldn’t connect. Card details are still available.",
        ),
        retry,
      );
    } finally {
      clearTimeout(timer);
    }
  }
  load();
}
