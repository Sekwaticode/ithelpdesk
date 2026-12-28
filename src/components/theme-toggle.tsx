"use client";

import { SunMoon } from "lucide-react";
import { Segmented } from "@/components/charts";
import { isDark, setTheme, useTheme, type Theme } from "@/lib/theme-client";

export function ThemeToggle() {
  return (
    <button type="button" onClick={(event) => setTheme(isDark() ? "light" : "dark", event.currentTarget)} aria-label="Switch theme">
      <SunMoon size={18} aria-hidden="true" />
      <span className="tip" aria-hidden="true">Theme</span>
    </button>
  );
}

const THEMES: { id: Theme; label: string }[] = [{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "system", label: "Device" }];

export function ThemePicker({ initial }: { initial: Theme }) {
  return <Segmented label="Theme" items={THEMES} value={useTheme(initial)} onChange={(theme) => setTheme(theme)} />;
}
