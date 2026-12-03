// Company-branded themes, each with light and dark mode. The two companies compete, so they look different in more than color:
//   FiveSTAR "garden": clean white page, deep green, soft serif display type (Fraunces), round pill shapes, airy light sidebar.
//   Capital  "ledger": white page with charcoal sidebar, gold on charcoal, geometric display type (Space Grotesk) with uppercase
//                      tracked labels, tighter corners, dark sidebar with a thin gold marker on the active item.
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
  header: string;      // phone top bar background
  onHeader: string;    // text on top bar
  sidebar: string;     // desktop sidebar background
  onSidebar: string;
  onSidebarMuted: string;
  navActiveBg: string;
  navActiveText: string;
  hero: string;        // the one solid tile for the key number
  onHero: string;
  heroAccent: string;  // the key number itself
  good: { bg: string; fg: string };
  warn: { bg: string; fg: string };
  info: { bg: string; fg: string };
  notice: { bg: string; fg: string };
  font: { display: string | undefined; label: string | undefined };
  labelUpper: boolean;     // eyebrows and table heads in caps
  titleTracking: number;
  radius: { card: number; control: number; pill: number; hero: number };
  navStyle: "pill" | "bar";
}

const status = {
  light: { good: { bg: "#e2f2e6", fg: "#1c6630" }, warn: { bg: "#fbe9e7", fg: "#a3261a" }, info: { bg: "#e6eefa", fg: "#1d4d8a" }, notice: { bg: "#fff3d4", fg: "#7a5900" } },
  dark: { good: { bg: "#17321f", fg: "#8ed6a3" }, warn: { bg: "#3a1a17", fg: "#f2a59b" }, info: { bg: "#172338", fg: "#9cc0f2" }, notice: { bg: "#3a2e10", fg: "#f0cf7c" } },
};

type Mode = Omit<Theme, "company" | "dark" | "good" | "warn" | "info" | "notice" | "font" | "labelUpper" | "titleTracking" | "radius" | "navStyle">;
const brand: Record<CompanySlug, { light: Mode; dark: Mode; font: Theme["font"]; labelUpper: boolean; titleTracking: number; radius: Theme["radius"]; navStyle: Theme["navStyle"] }> = {
  fivestar: {
    font: { display: "Fraunces_600SemiBold", label: undefined },
    labelUpper: false, titleTracking: -0.6,
    radius: { card: 24, control: 999, pill: 999, hero: 28 },
    navStyle: "pill",
    light: {
      bg: "#ffffff", surface: "#ffffff", surfaceAlt: "#f3f5f1", border: "#e5e8e2", text: "#1b2119", textMuted: "#5f6a5c",
      primary: "#225238", onPrimary: "#ffffff", primarySoft: "#e3ede4", header: "#225238", onHeader: "#ffffff",
      sidebar: "#ffffff", onSidebar: "#1b2119", onSidebarMuted: "#5f6a5c", navActiveBg: "#225238", navActiveText: "#ffffff",
      hero: "#225238", onHero: "#dcebd9", heroAccent: "#ffffff",
    },
    dark: {
      bg: "#0f1411", surface: "#171f1a", surfaceAlt: "#212b24", border: "#28332c", text: "#e8ede6", textMuted: "#9aa699",
      primary: "#7cc497", onPrimary: "#0b1a11", primarySoft: "#1b2b21", header: "#173826", onHeader: "#e8ede6",
      sidebar: "#0f1411", onSidebar: "#e8ede6", onSidebarMuted: "#9aa699", navActiveBg: "#7cc497", navActiveText: "#0b1a11",
      hero: "#1d4630", onHero: "#bcd8c2", heroAccent: "#f2f7ef",
    },
  },
  capital: {
    font: { display: "SpaceGrotesk_700Bold", label: "SpaceGrotesk_600SemiBold" },
    labelUpper: true, titleTracking: -1.0,
    radius: { card: 12, control: 8, pill: 6, hero: 14 },
    navStyle: "bar",
    light: {
      bg: "#ffffff", surface: "#ffffff", surfaceAlt: "#f4f4f2", border: "#e6e6e2", text: "#17181b", textMuted: "#62646b",
      // Gold is light, so it carries dark text for readable contrast.
      primary: "#b8862b", onPrimary: "#17140c", primarySoft: "#f5ecda", header: "#17181b", onHeader: "#e8c77e",
      sidebar: "#17181b", onSidebar: "#f2efe6", onSidebarMuted: "#9b9a94", navActiveBg: "#24262a", navActiveText: "#e8c77e",
      hero: "#17181b", onHero: "#b4b1a8", heroAccent: "#e8c77e",
    },
    dark: {
      bg: "#0e0f11", surface: "#17181b", surfaceAlt: "#212226", border: "#2a2c30", text: "#eceae4", textMuted: "#9b9a94",
      primary: "#dcaa48", onPrimary: "#17140c", primarySoft: "#2c2412", header: "#0a0b0c", onHeader: "#e8c77e",
      sidebar: "#0a0b0c", onSidebar: "#eceae4", onSidebarMuted: "#8a8983", navActiveBg: "#1c1d20", navActiveText: "#e8c77e",
      hero: "#1f1a0f", onHero: "#bfb39a", heroAccent: "#ecc570",
    },
  },
};

export function makeTheme(company: CompanySlug, dark: boolean): Theme {
  const b = brand[company];
  const mode = dark ? "dark" : "light";
  return { company, dark, ...status[mode], ...b[mode], font: b.font, labelUpper: b.labelUpper, titleTracking: b.titleTracking, radius: b.radius, navStyle: b.navStyle };
}

export const ThemeContext = createContext<Theme>(makeTheme("fivestar", false));
export const useTheme = () => useContext(ThemeContext);
