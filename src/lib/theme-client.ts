import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "system";

const root = () => document.documentElement;
const saved = (): Theme => (root().dataset.theme as Theme | undefined) ?? "system";

export const isDark = () => (saved() === "system" ? matchMedia("(prefers-color-scheme: dark)").matches : saved() === "dark");

/** Applies and remembers a theme. With a button, the new theme spreads out from it. */
export function setTheme(theme: Theme, button?: HTMLElement) {
  const apply = () => {
    if (theme === "system") delete root().dataset.theme;
    else root().dataset.theme = theme;
    document.cookie = `theme=${theme}; path=/; max-age=${theme === "system" ? 0 : 31_536_000}; samesite=lax`;
  };
  if (!button || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const box = button.getBoundingClientRect();
  const x = box.left + box.width / 2, y = box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(() => root().animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
    { duration: 620, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
  )).catch(() => { /* The spread is decoration. */ });
}

function subscribe(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(root(), { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

export const useTheme = (initial: Theme) => useSyncExternalStore(subscribe, saved, () => initial);
