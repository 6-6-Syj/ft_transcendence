import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        tavern: ["'Grenze Gotisch'", "serif"],
        ui: ["'Exo 2'", "sans-serif"],
        roboto: ["'Roboto'", "sans-serif"],
      },
      colors: {
        "tavern-bg": "#1a1a1a",
        "tavern-ink": "#3d2b18",
        "tavern-edge": "#2a1a0c",
        "tavern-brown": "#3a2412",
        "tavern-black": "#1a1208",
        "tavern-divider": "#6b4e2a",
        "tavern-brass": "#6b4a25",
        "tavern-gold": "#c9a84c",
        "tavern-gold-light": "#d4b483",
        "tavern-cream": "#f4e7c9",
        parchment: "#e2d0a4",
        "parchment-dark": "#c9b27c",
        "parchment-light": "#efe3c4",
        "tavern-success": "#4d7c3f",
        "tavern-success-light": "#8bab6c",
        "tavern-danger": "#7a2e2e",
        "tavern-danger-light": "#c15c5c",
      },
    },
  },
  plugins: [],
} satisfies Config;

// This config file allows to declare variables we can use in tailwind class
