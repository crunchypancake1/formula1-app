const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface KeyedItem {
  key: string;
  html: string;
  className?: string;
}

/**
 * Reconciles `container`'s children against `items` by key: an element is only
 * rewritten when its markup changes, new keys are created, missing keys removed,
 * and order follows `items`. Rows that move slide to their new place (FLIP)
 * unless the user prefers reduced motion.
 */
export function reconcile(container: HTMLElement, items: readonly KeyedItem[], tag = "div"): void {
  const existing = new Map<string, HTMLElement>();
  for (const child of Array.from(container.children) as HTMLElement[]) {
    if (child.dataset.key !== undefined) existing.set(child.dataset.key, child);
  }

  const before = new Map<string, DOMRect>();
  existing.forEach((node, key) => before.set(key, node.getBoundingClientRect()));

  const wanted = new Set(items.map((i) => i.key));
  existing.forEach((node, key) => {
    if (!wanted.has(key)) node.remove();
  });

  let cursor: Element | null = container.firstElementChild;
  for (const item of items) {
    let node = existing.get(item.key);
    if (!node) {
      node = document.createElement(tag);
      node.dataset.key = item.key;
    }
    if (node.dataset.sig !== item.html) {
      node.innerHTML = item.html;
      node.dataset.sig = item.html;
    }
    const cls = item.className ?? "";
    if (node.className !== cls) node.className = cls;
    if (node !== cursor) container.insertBefore(node, cursor);
    else cursor = cursor.nextElementSibling;
  }

  if (reducedMotion()) return;
  for (const item of items) {
    const node = container.querySelector<HTMLElement>(`[data-key="${CSS.escape(item.key)}"]`);
    const prev = before.get(item.key);
    if (!node || !prev) continue;
    const dy = prev.top - node.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) continue;
    node.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 250, easing: "ease-out" });
  }
}
