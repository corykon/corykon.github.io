export const validCard = (id) => /^base[1-4]-[0-9]+$/.test(id);
export function normalizeCards(data = {}) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  return Object.fromEntries(
    Object.entries(data)
      .filter(([id]) => validCard(id))
      .map(([id, value]) => [
        id,
        value === true
          ? 1
          : Number.isInteger(value)
            ? Math.max(0, Math.min(999, value))
            : 0,
      ]),
  );
}
export const binderColors = [
  "#7765ed",
  "#e568aa",
  "#e67d4c",
  "#d3a32b",
  "#2ba889",
  "#428bd5",
  "#35aebc",
  "#9162b8",
  "#d4556c",
  "#75869b",
];
export const binderIcons = ["book-open", "layers", "sparkles", "grid-2x2"];
export function localBinder(saved = {}) {
  return {
    color: binderColors.includes(saved?.color) ? saved.color : binderColors[0],
    icon: binderIcons.includes(saved?.icon) ? saved.icon : binderIcons[0],
    name: typeof saved?.name === "string" ? saved.name.slice(0, 30) : "",
    cards: normalizeCards(
      saved?.cards ??
        Object.fromEntries(
          (Array.isArray(saved?.owned) ? saved.owned : [])
            .filter((id) => typeof id === "string" && validCard(id))
            .map((id) => [id, 1]),
        ),
    ),
  };
}
