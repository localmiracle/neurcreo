import { useLayoutEffect, useRef, useState } from "react";

// Keep surrounding text and field labels available to assistive technology.
const controls =
  "button, a[href], input, select, textarea, summary, [tabindex], [contenteditable=true]";
function isolate(
  root: HTMLElement,
  target: HTMLElement | null,
  owned: Set<HTMLElement>,
) {
  const blocked = new Set(
    Array.from(root.querySelectorAll<HTMLElement>(controls)).filter(
      (node) =>
        node !== target && !target?.contains(node) && !node.contains(target),
    ),
  );
  for (const node of owned) {
    if (!blocked.has(node)) {
      node.inert = false;
      owned.delete(node);
    }
  }
  for (const node of blocked) {
    if (!node.inert) {
      node.inert = true;
      owned.add(node);
    }
  }
}

export function useTourSpotlight(anchor: string, done: boolean, scene: string) {
  const stage = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const key = [scene, anchor, done].join("|");
  const [measurement, setMeasurement] = useState<{
    key: string;
    state: "loading" | "ready" | "missing";
  }>();
  const availability = measurement?.key === key ? measurement.state : "loading";
  const [locate, setLocate] = useState(0);

  useLayoutEffect(() => {
    const viewport = stage.current!,
      root = content.current!,
      panel = card.current!,
      outline = ring.current!;
    const owned = new Set<HTMLElement>();
    let frame = 0,
      expired = false,
      reveal = true;
    const deadline = window.setTimeout(() => {
      expired = true;
      schedule();
    }, 7000);
    const sizes = new ResizeObserver(schedule);
    sizes.observe(viewport);
    sizes.observe(root);
    sizes.observe(panel);
    const descriptions = new Map<HTMLElement, string | null>();

    function layout() {
      const el = done
        ? null
        : root.querySelector<HTMLElement>(
            '[data-tour-anchor="' + CSS.escape(anchor) + '"]',
          );
      const found = el?.getClientRects().length ? el : null;
      const changed = target.current !== found;
      if (changed) {
        if (target.current) sizes.unobserve(target.current);
        target.current = found;
        if (found) sizes.observe(found);
      }
      isolate(root, found, owned);
      const error = root.querySelector('[role="alert"]');
      const pending = root.querySelector(".loading");
      const ready = done
        ? root.childElementCount > 0 && !pending && !error
        : !!found;
      const state = ready ? "ready" : error || expired ? "missing" : "loading";
      setMeasurement((previous) =>
        previous?.key === key && previous.state === state
          ? previous
          : { key, state },
      );
      const width = viewport.offsetParent?.clientWidth ?? window.innerWidth;
      const height = Math.min(
        viewport.offsetParent?.clientHeight ?? window.innerHeight,
        window.visualViewport?.height ?? window.innerHeight,
      );
      const margin = 12,
        gap = 22;
      const maxLeft = width - panel.offsetWidth - margin;
      const maxTop = height - panel.offsetHeight - margin;
      const frameTarget =
        found instanceof HTMLInputElement &&
        ["checkbox", "range"].includes(found.type)
          ? found.closest("label") || found
          : found;
      if (found && frameTarget && (changed || reveal)) {
        frameTarget.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          behavior: "instant",
        });
        const bounds = frameTarget.getBoundingClientRect();
        const top = viewport.getBoundingClientRect().top + 16;
        const bottom = width < 700 ? maxTop - gap : height - 18;
        if (bounds.bottom > bottom || bounds.top < top) {
          viewport.scrollBy({
            top:
              bounds.top -
              top -
              Math.max(0, (bottom - top - bounds.height) * 0.35),
            behavior: "instant",
          });
        }
        if (!descriptions.has(found))
          descriptions.set(found, found.getAttribute("aria-describedby"));
        const existing = descriptions.get(found);
        found.setAttribute(
          "aria-describedby",
          [existing, "tour-instruction"].filter(Boolean).join(" "),
        );
        found.focus({ preventScroll: true });
        reveal = false;
      }
      let left = width < 700 ? (width - panel.offsetWidth) / 2 : maxLeft;
      let top = maxTop;
      if (frameTarget) {
        const rect = frameTarget.getBoundingClientRect();
        Object.assign(outline.style, {
          transform:
            "translate3d(" + (rect.left - 4) + "px," + (rect.top - 4) + "px,0)",
          width: rect.width + 8 + "px",
          height: rect.height + 8 + "px",
        });
        outline.dataset.visible = "true";
        if (width >= 700) {
          left = Math.min(rect.left, maxLeft);
          top =
            rect.bottom + gap <= maxTop
              ? rect.bottom + gap
              : rect.top - gap - panel.offsetHeight;
          if (top < margin && rect.right + gap <= maxLeft) {
            left = rect.right + gap;
            top = rect.top;
          }
        }
      } else {
        outline.dataset.visible = "false";
      }
      panel.style.transform =
        "translate3d(" +
        Math.max(margin, Math.min(left, maxLeft)) +
        "px," +
        Math.max(margin, Math.min(top, maxTop)) +
        "px,0)";
      panel.dataset.placed = "true";
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(layout);
    }
    const changes = new MutationObserver(schedule);
    changes.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "class", "hidden"],
    });
    const resized = () => {
      reveal = true;
      schedule();
    };
    window.addEventListener("resize", resized);
    window.visualViewport?.addEventListener("resize", resized);
    viewport.addEventListener("scroll", schedule, true);
    schedule();
    return () => {
      clearTimeout(deadline);
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener("resize", resized);
      window.visualViewport?.removeEventListener("resize", resized);
      viewport.removeEventListener("scroll", schedule, true);
      for (const node of owned) node.inert = false;
      for (const [node, original] of descriptions) {
        if (original === null) node.removeAttribute("aria-describedby");
        else node.setAttribute("aria-describedby", original);
      }
      target.current = null;
    };
  }, [anchor, done, key, locate]);
  return {
    stage,
    content,
    card,
    ring,
    target,
    availability,
    cueKey: locate,
    locate: () => setLocate((n) => n + 1),
  };
}
