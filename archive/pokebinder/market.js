import { create, icon } from "./ui.js";

const key = "pokebinder.market.v2";
const live = "https://raw.githubusercontent.com/corykon/corykon.github.io/main/archive/pokebinder/assets/market-prices.json";
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
let snapshot;

function valid(data) {
  return data?.version === 2 && /^\d{4}-\d{2}-\d{2}$/.test(data?.date) && data.cards && typeof data.cards === "object";
}

async function load() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(key));
    if (valid(cached)) return cached;
  } catch { /* Storage can be unavailable. */ }
  for (const url of [live, new URL("./assets/market-prices.json", import.meta.url)]) {
    try {
      const response = await fetch(url, { cache: "no-cache", signal: AbortSignal.timeout(6000) });
      if (!response.ok) continue;
      const data = await response.json();
      if (!valid(data)) continue;
      try { sessionStorage.setItem(key, JSON.stringify(data)); } catch { /* Use memory instead. */ }
      return data;
    } catch { /* Try the bundled snapshot. */ }
  }
}

export async function updateOwnedValue(node, collections, setId) {
  snapshot ??= load();
  const data = await snapshot;
  let cents = 0;
  let priced = 0;
  let missing = 0;
  for (const cards of collections) {
    for (const [id, copies] of Object.entries(cards)) {
      if (copies <= 0 || (setId && !id.startsWith(setId + "-"))) continue;
      const price = data?.cards[id]?.[0];
      if (Number.isFinite(price)) {
        cents += Math.round(price * 100) * copies;
        priced += copies;
      } else {
        missing += copies;
      }
    }
  }
  node.textContent = missing && !priced ? "Unavailable" : usd.format(cents / 100);
  node.title = missing ? `Excludes ${missing} unpriced copies.` : "Includes all owned copies.";
}

export function marketValue(card, detailed = false) {
  const node = create("span", detailed ? "market-detail" : "market-value rarity");
  if (detailed) node.textContent = "Loading…";
  snapshot ??= load();
  snapshot.then(data => {
    const quote = data?.cards[card.id];
    if (!quote || !Number.isFinite(quote[0])) {
      if (detailed) node.textContent = "Unavailable";
      else node.hidden = true;
      return;
    }
    const [year, month, day] = data.date.split("-");
    const description = `Market value ${month}/${day}/${year.slice(-2)}, TCGPlayer`;
    const price = detailed ? create("span") : node;
    price.textContent = usd.format(quote[0]);
    price.title = description;
    price.setAttribute("aria-label", `${price.textContent}. ${description}`);
    if (detailed) {
      const link = create("a", "market-source", "View on TCGplayer");
      link.href = `https://www.tcgplayer.com/product/${quote[2]}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.append(icon("arrow-up-right"));
      node.replaceChildren(price, link);
    }
  });
  return node;
}
