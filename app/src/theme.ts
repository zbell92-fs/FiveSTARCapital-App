// Company-branded themes: FiveSTAR = green, Capital = gold, each with light and dark mode.
import { createContext, useContext } from "react";
import type { CompanySlug } from "./sampleData";

export interface Theme {
  company: CompanySlug;
  dark: boolean;
  bg: string;          // page background
  surface: string;     // cards, inputs
  surfaceAlt: string;  // chips, subtle fills
  border: string;
  text: string;
  textMuted: string;
  primary: string;     // buttons, links, selection
  onPrimary: string;   // text on primary
  primarySoft: string; // tinted backgrounds
  header: string;      // top bar background
  onHeader: string;    // text on top bar
  good: { bg: string; fg: string };
  warn: { bg: string; fg: string };
  info: { bg: string; fg: string };
  notice: { bg: string; fg: string };
}

const base = {
  light: {
    bg: "#f4f5f3", surface: "#ffffff", surfaceAlt: "#eceeea", border: "#dfe3dd",
    text: "#1b211d", textMuted: "#5d6660",
    good: { bg: "#e2f2e6", fg: "#1c6630" }, warn: { bg: "#fbe9e7", fg: "#a3261a" },
    info: { bg: "#e6eefa", fg: "#1d4d8a" }, notice: { bg: "#fff3d4", fg: "#7a5900" },
  },
  dark: {
    bg: "#0e1210", surface: "#171d19", surfaceAlt: "#212923", border: "#2c352f",
    text: "#e7ebe8", textMuted: "#9ba59f",
    good: { bg: "#17321f", fg: "#8ed6a3" }, warn: { bg: "#3a1a17", fg: "#f2a59b" },
    info: { bg: "#172338", fg: "#9cc0f2" }, notice: { bg: "#3a2e10", fg: "#f0cf7c" },
  },
};

const brand: Record<CompanySlug, { light: Partial<Theme>; dark: Partial<Theme> }> = {
  fivestar: {
    light: { primary: "#225238", onPrimary: "#ffffff", primarySoft: "#e3efe7", header: "#225238", onHeader: "#ffffff" },
    dark: { primary: "#6dbd8c", onPrimary: "#0b1a11", primarySoft: "#18301f", header: "#14301f", onHeader: "#e7ebe8" },
  },
  capital: {
    // Gold is light, so it carries dark text for readable contrast.
    light: { primary: "#b8862b", onPrimary: "#1f1708", primarySoft: "#f6ecd8", header: "#b8862b", onHeader: "#1f1708" },
    dark: { primary: "#dcaa48", onPrimary: "#1f1708", primarySoft: "#33280f", header: "#3a2c0e", onHeader: "#f3e3bd" },
  },
};

export function makeTheme(company: CompanySlug, dark: boolean): Theme {
  const mode = dark ? "dark" : "light";
  return { company, dark, ...base[mode], ...brand[company][mode] } as Theme;
}

export const ThemeContext = createContext<Theme>(makeTheme("fivestar", false));
export const useTheme = () => useContext(ThemeContext);
