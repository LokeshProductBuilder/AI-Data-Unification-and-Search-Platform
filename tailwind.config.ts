import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#eef2f8",
          subtle: "#f5f7fb",
          raised: "#ffffff",
          overlay: "#e4eaf4",
        },
        border: {
          DEFAULT: "#cbd4e3",
          subtle: "#e1e7f1",
          strong: "#9dacc4",
        },
        fg: {
          DEFAULT: "#0c1424",
          muted: "#475269",
          subtle: "#5b667d",
        },
        accent: {
          DEFAULT: "#1b5bd7",
          hover: "#1447ad",
          soft: "#d6e3fb",
        },
        marker: {
          DEFAULT: "#ffe14d",
          hover: "#ffd61f",
        },
        danger: "#b3261e",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "none" },
        },
        "slide-in": {
          from: { transform: "translateX(32px)", opacity: "0" },
          to: { transform: "none", opacity: "1" },
        },
        swipe: {
          from: { backgroundSize: "0% 100%" },
          to: { backgroundSize: "100% 100%" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        rise: "rise 0.25s ease-out",
        "slide-in": "slide-in 0.2s ease-out",
        swipe: "swipe 0.5s 0.2s ease-out both",
        shimmer: "shimmer 1.5s infinite",
      },
    },
  },
  plugins: [],
};

export default config;
