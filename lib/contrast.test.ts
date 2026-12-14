import { describe, it, expect } from "vitest";

// WCAG 2.1 relative luminance
function luminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Token values (resolved from globals.css)
const TOKENS = {
  "brand-25":  "#F5F8F7",
  "brand-50":  "#F0F7F5",
  "brand-100": "#DCE9E6",
  "brand-700": "#0B4F4B",
  "brand-600": "#2E7D76",
  "brand-900": "#0B2927",
  "brand-950": "#071A19",
  white:       "#FFFFFF",
  "slate-800": "#1E293B",

  "text-primary-light":   "#0F1B1A",
  "text-secondary-light": "#475569",
  "text-muted-light":     "#5B6B80",
  "text-primary-dark":    "#F1F5F9",
  "text-secondary-dark":  "#CBD5E1",
  "text-muted-dark":      "#94A3B8",

  "success-700": "#047857",
  "success-50":  "#ECFDF5",
  "warning-700": "#B45309",
  "warning-50":  "#FFFBEB",
  "danger-700":  "#BE123C",
  "danger-50":   "#FFF1F2",
  "info-700":    "#1D4ED8",
  "info-50":     "#EFF6FF",
};
const T = TOKENS;

const AA_TEXT = 4.5;
const AA_UI = 3.0;

describe("contrast: light mode text on surfaces", () => {
  const lightSurfaces = [T.white, T["brand-25"], T["brand-50"]];
  for (const bg of lightSurfaces) {
    it(`text-primary (#0F1B1A) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-primary-light"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`text-secondary (#475569) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-secondary-light"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`text-muted (#64748B) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-muted-light"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }
});

describe("contrast: dark mode text on surfaces", () => {
  const darkSurfaces = [T["slate-800"], T["brand-950"]];
  for (const bg of darkSurfaces) {
    it(`text-primary-dark (#F1F5F9) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-primary-dark"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`text-secondary-dark (#CBD5E1) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-secondary-dark"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
    it(`text-muted-dark (#94A3B8) on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["text-muted-dark"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }
});

describe("contrast: brand-700 (link/action) on light surfaces", () => {
  for (const bg of [T.white, T["brand-25"], T["brand-50"]]) {
    it(`brand-700 on ${bg} ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(T["brand-700"], bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }
});

describe("contrast: brand-600 (focus ring) on surfaces ≥ 3:1 (UI component)", () => {
  for (const bg of [T.white, T["brand-25"], T["brand-50"]]) {
    it(`brand-600 on ${bg} ≥ ${AA_UI}`, () => {
      expect(contrastRatio(T["brand-600"], bg)).toBeGreaterThanOrEqual(AA_UI);
    });
  }
});

describe("contrast: white text on brand-700 (buttons)", () => {
  it(`white on brand-700 ≥ ${AA_TEXT}`, () => {
    expect(contrastRatio(T.white, T["brand-700"])).toBeGreaterThanOrEqual(AA_TEXT);
  });
});

describe("contrast: semantic pill text (700 on 50 background)", () => {
  const pairs: [string, string, string][] = [
    ["success-700", T["success-700"], T["success-50"]],
    ["warning-700", T["warning-700"], T["warning-50"]],
    ["danger-700",  T["danger-700"],  T["danger-50"]],
    ["info-700",    T["info-700"],    T["info-50"]],
  ];
  for (const [name, fg, bg] of pairs) {
    it(`${name} on its 50 bg ≥ ${AA_TEXT}`, () => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }
});

// Form controls (components/ui/checkbox.tsx, switch.tsx). Values mirror --control-* in globals.css.
describe("contrast: checkbox and switch states ≥ 3:1 (UI component)", () => {
  const light = { off: "#64748B", on: T["brand-700"], mark: T.white, surfaces: [T.white, T["brand-25"], T["brand-50"]] };
  const dark = { off: "#94A3B8", on: "#3D9B93" /* brand-500 */, mark: T["brand-950"], surfaces: [T["slate-800"], T["brand-950"], T["brand-900"]] };
  for (const [mode, c] of [["light", light], ["dark", dark]] as const) {
    for (const bg of c.surfaces) {
      it(`${mode}: unchecked border / off outline + thumb on ${bg} ≥ ${AA_UI}`, () => {
        expect(contrastRatio(c.off, bg)).toBeGreaterThanOrEqual(AA_UI);
      });
      it(`${mode}: checked fill on ${bg} ≥ ${AA_UI}`, () => {
        expect(contrastRatio(c.on, bg)).toBeGreaterThanOrEqual(AA_UI);
      });
    }
    it(`${mode}: check mark / thumb on the checked fill ≥ ${AA_UI}`, () => {
      expect(contrastRatio(c.mark, c.on)).toBeGreaterThanOrEqual(AA_UI);
    });
  }
});

describe("contrast: error border and the inset surface (Phase 8 A5)", () => {
  const danger500 = "#F43F5E";
  for (const bg of ["#FFFFFF", "#1E293B", "#172033"]) {
    it(`danger-500 border on ${bg} ≥ 3:1`, () => {
      expect(contrastRatio(danger500, bg)).toBeGreaterThanOrEqual(3);
    });
  }
  it("text-muted stays AA on the dark inset (#172033)", () => {
    expect(contrastRatio("#94A3B8", "#172033")).toBeGreaterThanOrEqual(4.5);
  });
});
