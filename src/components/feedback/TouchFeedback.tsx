import { useEffect } from "react";

const touchTargets = [
  ".ui-button",
  ".icon-button",
  ".mobile-bottom-nav__item",
  ".month-calendar__day",
  ".more-card",
  ".quick-actions button",
].join(",");

/** Captures the tap point so shared controls can render origin-aware feedback. */
export function TouchFeedback() {
  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLElement>(touchTargets);
      if (!control || control.matches(":disabled,[aria-disabled='true']")) return;

      const bounds = control.getBoundingClientRect();
      control.classList.add("has-touch-origin");
      control.style.setProperty("--touch-origin-x", Math.max(0, event.clientX - bounds.left) + "px");
      control.style.setProperty("--touch-origin-y", Math.max(0, event.clientY - bounds.top) + "px");
      control.style.setProperty("--touch-origin-radius", Math.ceil(Math.max(bounds.width, bounds.height) * 1.05) + "px");
    }

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => document.removeEventListener("pointerdown", handlePointerDown, true);
  }, []);

  return null;
}
