import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  // lib/ holds class strings too (category palette, avatar colours), so it must be scanned.
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "var(--font-plex-arabic)", "system-ui", "sans-serif"],
        arabic: ["var(--font-plex-arabic)", "var(--font-inter)", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          25:  "var(--brand-25)",
          50:  "var(--brand-50)",
          100: "var(--brand-100)",
          200: "var(--brand-200)",
          300: "var(--brand-300)",
          400: "var(--brand-400)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
          700: "var(--brand-700)",
          800: "var(--brand-800)",
          900: "var(--brand-900)",
          950: "var(--brand-950)",
        },
        success: {
          50:  "var(--success-50)",
          500: "var(--success-500)",
          700: "var(--success-700)",
        },
        warning: {
          50:  "var(--warning-50)",
          500: "var(--warning-500)",
          700: "var(--warning-700)",
        },
        danger: {
          50:  "var(--danger-50)",
          500: "var(--danger-500)",
          700: "var(--danger-700)",
        },
        info: {
          50:  "var(--info-50)",
          500: "var(--info-500)",
          700: "var(--info-700)",
        },
        surface: {
          page:    "var(--surface-page)",
          card:    "var(--surface-card)",
          raised:  "var(--surface-raised)",
          inset:   "var(--surface-inset)",
          sidebar: "var(--surface-sidebar)",
          overlay: "var(--surface-overlay)",
        },
        control: {
          off:  "var(--control-off)",
          on:   "var(--control-on)",
          mark: "var(--control-mark)",
        },
      },
      textColor: {
        primary:   "var(--text-primary)",
        secondary: "var(--text-secondary)",
        muted:     "var(--text-muted)",
        "on-brand": "var(--text-on-brand)",
        link:      "var(--text-link)",
        "link-hover": "var(--text-link-hover)",
      },
      borderColor: {
        DEFAULT: "var(--border-default)",
        muted:   "var(--border-muted)",
        focus:   "var(--border-focus)",
      },
      borderRadius: {
        sm:   "var(--radius-sm)",
        md:   "var(--radius-md)",
        lg:   "var(--radius-lg)",
        full: "var(--radius-full)",
      },
      boxShadow: {
        sm:  "var(--shadow-sm)",
        md:  "var(--shadow-md)",
        lg:  "var(--shadow-lg)",
      },
      transitionDuration: {
        fast:   "var(--duration-fast)",
        normal: "var(--duration-normal)",
      },
      keyframes: {
        ring: {
          "0%, 100%": { transform: "rotate(0deg)" },
          "15%":       { transform: "rotate(18deg)" },
          "30%":       { transform: "rotate(-16deg)" },
          "45%":       { transform: "rotate(14deg)" },
          "60%":       { transform: "rotate(-10deg)" },
          "75%":       { transform: "rotate(6deg)" },
          "90%":       { transform: "rotate(-3deg)" },
        },
      },
      animation: {
        ring: "ring 0.5s ease-in-out",
      },
    },
  },
  plugins: [],
};
export default config;
