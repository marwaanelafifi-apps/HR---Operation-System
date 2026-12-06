import { describe, it, expect } from "vitest";
import { CATEGORY_HUES, CATEGORY_PILL, CATEGORY_ICON, ROLE_HUE } from "./category-palette";

// Tailwind v3 default palette values (and the brand tokens from globals.css) for every
// class the category palette uses.
const HEX: Record<string, string> = {
  "brand-50": "#F0F7F5", "brand-700": "#0B4F4B", "brand-900": "#0B2927", "brand-300": "#8FD4C6",
  "blue-50": "#EFF6FF", "blue-700": "#1D4ED8", "blue-950": "#172554", "blue-300": "#93C5FD",
  "cyan-50": "#ECFEFF", "cyan-700": "#0E7490", "cyan-950": "#083344", "cyan-300": "#67E8F9",
  "emerald-50": "#ECFDF5", "emerald-700": "#047857", "emerald-950": "#022C22", "emerald-300": "#6EE7B7",
  "amber-50": "#FFFBEB", "amber-700": "#B45309", "amber-950": "#451A03", "amber-300": "#FCD34D",
  "orange-50": "#FFF7ED", "orange-700": "#C2410C", "orange-950": "#431407", "orange-300": "#FDBA74",
  "rose-50": "#FFF1F2", "rose-700": "#BE123C", "rose-950": "#4C0519", "rose-300": "#FDA4AF",
  "slate-100": "#F1F5F9", "slate-700": "#334155", "slate-800": "#1E293B", "slate-300": "#CBD5E1",
};

function luminance(hex: string): number {
  const ch = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(ch[0]) + 0.7152 * lin(ch[1]) + 0.0722 * lin(ch[2]);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Pulls the colour name out of e.g. "dark:bg-blue-950" → "blue-950". */
function pick(classes: string, prefix: string, dark: boolean): string {
  const tok = classes.split(" ").find(c => (dark ? c.startsWith(`dark:${prefix}-`) : c.startsWith(`${prefix}-`)));
  if (!tok) throw new Error(`no ${dark ? "dark " : ""}${prefix} class in "${classes}"`);
  return tok.replace(/^dark:/, "").slice(prefix.length + 1);
}

describe("category palette", () => {
  for (const hue of CATEGORY_HUES) {
    it(`${hue} pill text is AA (≥ 4.5:1) in light mode`, () => {
      const cls = CATEGORY_PILL[hue];
      expect(ratio(HEX[pick(cls, "text", false)], HEX[pick(cls, "bg", false)])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${hue} pill text is AA (≥ 4.5:1) in dark mode`, () => {
      const cls = CATEGORY_PILL[hue];
      expect(ratio(HEX[pick(cls, "text", true)], HEX[pick(cls, "bg", true)])).toBeGreaterThanOrEqual(4.5);
    });
    it(`${hue} icon colour matches its pill text`, () => {
      expect(pick(CATEGORY_ICON[hue], "text", false)).toBe(pick(CATEGORY_PILL[hue], "text", false));
    });
  }

  it("contains no purple, violet, indigo or fuchsia", () => {
    const all = JSON.stringify(CATEGORY_PILL) + JSON.stringify(CATEGORY_ICON);
    expect(all).not.toMatch(/purple|violet|indigo|fuchsia/);
  });

  it("gives every default role its own hue", () => {
    const hues = Object.values(ROLE_HUE);
    expect(new Set(hues).size).toBe(hues.length);
  });
});
