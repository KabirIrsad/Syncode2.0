/** @type {import('tailwindcss').Config} */

// Syncode's look: warm "paper" greys, ink-black text and buttons, and one
// vermilion accent used sparingly (active states, focus, the logo caret).
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        // Warm greys. Overrides Tailwind's cool "neutral" palette everywhere.
        neutral: {
          50: "#f7f5f0", // page background ("paper")
          100: "#efece5",
          200: "#e3dfd5", // hairline borders
          300: "#cfc9bd",
          400: "#a39d91",
          500: "#78736a",
          600: "#5a564f",
          700: "#44413b",
          800: "#2c2a26",
          900: "#1b1a17", // ink
          950: "#11100e",
        },
        accent: {
          50: "#fff3ee",
          100: "#ffe3d8",
          200: "#ffc4ae",
          300: "#ff9c7b",
          400: "#ff6f45",
          500: "#f4511e",
          600: "#dc420f",
          700: "#b5340c",
          800: "#8f2b10",
          900: "#742612",
        },
      },
      // Slightly larger than Tailwind's defaults, for easier reading.
      fontSize: {
        xs: ["13px", { lineHeight: "18px" }],
        sm: ["15px", { lineHeight: "22px" }],
        base: ["16.5px", { lineHeight: "26px" }],
        lg: ["19px", { lineHeight: "28px" }],
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
        display: ['"Instrument Serif"', "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        // A hard, offset shadow used for dialogs and menus (feels printed, not glossy).
        block: "4px 4px 0 0 #1b1a17",
        "block-lg": "6px 6px 0 0 #1b1a17",
      },
      keyframes: {
        blink: { "0%, 49%": { opacity: "1" }, "50%, 100%": { opacity: "0" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "pop-in": { from: { opacity: "0", transform: "translateY(6px) scale(0.98)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        blink: "blink 1.1s step-end infinite",
        "fade-in": "fade-in 0.15s ease-out",
        "pop-in": "pop-in 0.18s ease-out",
      },
    },
  },
  plugins: [],
};
