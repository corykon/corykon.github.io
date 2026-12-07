import { localBinder } from "./collection.js";
export const libraryKey = "pokebinder.library.v2";
export function readLibrary(storage) {
  try {
    const raw = JSON.parse(storage.getItem(libraryKey));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return Object.fromEntries(
        Object.entries(raw)
          .filter(([id]) => /^[a-zA-Z0-9-]+$/.test(id))
          .map(([id, binder]) => [id, localBinder(binder)]),
      );
    }
  } catch {
    /* Fall through to single-binder migration. */
  }
  let legacy;
  try {
    legacy = JSON.parse(storage.getItem("pokebinder.v1"));
  } catch {
    /* No previous collection. */
  }
  const binder = localBinder(legacy);
  if (!binder.name && !Object.keys(binder.cards).length) return {};
  const library = {
    ["local-" + crypto.randomUUID()]: {
      ...binder,
      name: binder.name || "My collection",
    },
  };
  // Keep the legacy key intact as a backup. The v2 key prevents repeat migration.
  try {
    storage.setItem(libraryKey, JSON.stringify(library));
  } catch {
    /* Keep the migrated binder available for this visit. */
  }
  return library;
}
export function searchText(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function searchMatcher(query) {
  const normalize = value => searchText(value).replace(/[’']/g, "").trim().replace(/\s+/g, " ");
  const phrase = normalize(query);
  const tokens = phrase.split(" ");
  return value => {
    const text = normalize(value);
    if (text.includes(phrase)) return 0;
    return tokens.every(token => text.includes(token)) ? 1 : -1;
  };
}

export function highlight(node, text, query) {
  node.replaceChildren();
  text = text.normalize("NFC");
  const needle = searchText(query.trim());
  const haystack = searchText(text);
  if (!needle) {
    node.textContent = text;
    return;
  }
  let start = 0;
  let index;
  while ((index = haystack.indexOf(needle, start)) !== -1) {
    node.append(document.createTextNode(text.slice(start, index)));
    const mark = document.createElement("mark");
    mark.textContent = text.slice(index, index + needle.length);
    node.append(mark);
    start = index + needle.length;
  }
  node.append(document.createTextNode(text.slice(start)));
}
