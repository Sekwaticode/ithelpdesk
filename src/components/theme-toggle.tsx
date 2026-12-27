"use client";

import { SunMoon } from "lucide-react";

export function ThemeToggle() {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    document.cookie = `theme=${root.dataset.theme}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <button type="button" onClick={toggle} aria-label="Switch theme">
      <SunMoon size={18} aria-hidden="true" />
      <span className="tip" aria-hidden="true">Theme</span>
    </button>
  );
}
