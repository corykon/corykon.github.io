import { create, button, icon, typeBadge, rarityBadge } from "./ui.js";
let sequence = 0;
export function attachDropdown(trigger, panel, { openOnly = false } = {}) {
  panel.id ||= `dropdown-${++sequence}`;
  panel.classList.add("dropdown-panel");
  trigger.setAttribute("aria-controls", panel.id);
  trigger.setAttribute("aria-expanded", "false");
  const native = "showPopover" in HTMLElement.prototype;
  const anchored = CSS.supports("position-area: block-end");
  if (native) {
    panel.setAttribute("popover", "auto");
    trigger.setAttribute("popovertarget", panel.id);
    if (openOnly) trigger.setAttribute("popovertargetaction", "show");
  } else panel.hidden = true;
  function position() {
    if (native && anchored) return;
    const rect = trigger.getBoundingClientRect();
    panel.style.left =
      Math.max(12, Math.min(rect.left, innerWidth - panel.offsetWidth - 12)) +
      "px";
    panel.style.top =
      Math.max(
        12,
        Math.min(rect.bottom + 8, innerHeight - panel.offsetHeight - 12),
      ) + "px";
  }
  function close() {
    if (native) {
      if (panel.matches(":popover-open")) panel.hidePopover();
    } else {
      panel.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }
  }
  if (native)
    panel.addEventListener("toggle", (event) => {
      const open = event.newState === "open";
      trigger.setAttribute("aria-expanded", String(open));
      if (open) position();
    });
  else {
    trigger.addEventListener("click", () => {
      panel.hidden = openOnly ? false : !panel.hidden;
      trigger.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) position();
    });
    document.addEventListener("pointerdown", (event) => {
      if (!panel.contains(event.target) && !trigger.contains(event.target))
        close();
    });
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
        trigger.focus();
      }
    });
  }
  window.addEventListener("resize", () => {
    if (trigger.getAttribute("aria-expanded") === "true") position();
  });
  return { close };
}
export function multiFilter(label, values, selected, kind, onChange, format = value => value) {
  const wrap = create("div", "filter-dropdown");
  const trigger = button(label, null, "filter-trigger");
  const panel = create("div", "filter-options");
  panel.setAttribute("aria-label", label + " filters");
  const heading = create("div", "dropdown-heading");
  heading.append(create("strong", "", label));
  const clear = button("Clear");
  clear.addEventListener("click", () => {
    selected.clear();
    refresh();
    onChange();
  });
  heading.append(clear);
  panel.append(heading);
  const checks = [];
  const categories = kind === "type" ? ["Trainer", "Energy"].filter(value => values.includes(value)) : [];
  const regular = values.filter(value => !categories.includes(value));
  for (const value of [...regular, ...categories]) {
    if (regular.length && value === categories[0]) panel.append(create("hr", "type-divider"));
    const row = create("label", "filter-option");
    const input = create("input");
    input.type = "checkbox";
    input.value = value;
    input.checked = selected.has(value);
    input.setAttribute("aria-label", format(value));
    input.addEventListener("change", () => {
      if (input.checked) selected.add(value);
      else selected.delete(value);
      refresh();
      onChange();
    });
    row.append(
      input,
      kind === "type" ? typeBadge(value, true) : kind === "rarity" ? rarityBadge(value) : create("span", "", format(value)),
    );
    const count = create("span", "option-count", "0");
    count.dataset.facetValue = value;
    count.dataset.facetKind = kind;
    row.append(count);
    panel.append(row);
    checks.push(input);
  }
  function refresh() {
    const count = selected.size;
    trigger.replaceChildren();
    if (count === 1)
      trigger.append(
        kind === "type"
          ? typeBadge([...selected][0], true)
          : kind === "rarity" ? rarityBadge([...selected][0]) : create("span", "", format([...selected][0])),
      );
    else
      trigger.append(
        create("span", "", label),
        ...(count ? [create("span", "filter-count", count)] : []),
      );
    trigger.append(icon("chevron-right"));
    trigger.setAttribute(
      "aria-label",
      `${label}${count ? `, ${count} selected` : ""}`,
    );
    checks.forEach((input) => (input.checked = selected.has(input.value)));
  }
  wrap.append(trigger, panel);
  attachDropdown(trigger, panel);
  refresh();
  return wrap;
}
