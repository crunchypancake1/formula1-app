/**
 * One shared popup tip. Tap (or hover on a pointer device) any element carrying
 * `data-tip` to open it; an outside tap, scroll or Escape closes it. Targets are
 * real buttons, so the keyboard reaches them too. Only optional detail lives in
 * a tip — nothing a task depends on.
 */
let el: HTMLDivElement | null = null;
let owner: Element | null = null;

function ensure(): HTMLDivElement {
  if (el) return el;
  el = document.createElement("div");
  el.className = "tip";
  el.setAttribute("role", "tooltip");
  el.hidden = true;
  document.body.appendChild(el);
  return el;
}

export function hideTip(): void {
  if (el) el.hidden = true;
  owner = null;
}

export function showTip(target: Element, text: string): void {
  const tip = ensure();
  tip.textContent = text;
  tip.hidden = false;
  owner = target;
  const r = target.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  const above = r.top - h - 6;
  const top = above >= 8 ? above : r.bottom + 6;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

/** Closes the tip when the element it points at has been replaced by a re-render. */
export function syncTip(): void {
  if (owner && !owner.isConnected) hideTip();
}

export function initTips(): void {
  const hover = window.matchMedia("(hover: hover)");
  const tipTarget = (node: EventTarget | null) => (node as Element | null)?.closest("[data-tip]") ?? null;

  document.addEventListener("click", (e) => {
    const target = tipTarget(e.target);
    if (!target) return hideTip();
    if (owner === target) return hover.matches ? undefined : hideTip();
    showTip(target, target.getAttribute("data-tip") ?? "");
  });

  document.addEventListener("mouseover", (e) => {
    const target = tipTarget(e.target);
    if (hover.matches && target && target !== owner) showTip(target, target.getAttribute("data-tip") ?? "");
  });
  document.addEventListener("mouseout", (e) => {
    const target = tipTarget(e.target);
    if (hover.matches && target && target === owner && !target.contains(e.relatedTarget as Node | null)) hideTip();
  });

  window.addEventListener("scroll", hideTip, { passive: true });
  window.addEventListener("resize", hideTip);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideTip();
  });
}
