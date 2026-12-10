import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1rem", screens: { "2xl": "1200px" } },
    extend: {
      colors: {
        navy: { DEFAULT: "#0E2A47", 900: "#0A1F36", 800: "#0E2A47", 700: "#173B61", 600: "#245079", 100: "#E6EBF1", 50: "#F2F5F8" },
        teal: { DEFAULT: "#3F8F8B", 700: "#2F7370", 600: "#3F8F8B", 100: "#DCEDEB", 50: "#EEF6F5" },
        paper: "#F8F6F1",
        surface: "#FFFFFF",
        ink: "#22262B",
        mute: "#6B7684",
        line: "#E4E1D8",
        ok: { DEFAULT: "#4C8A62", bg: "#E6F1EA" },
        warn: { DEFAULT: "#B7791F", bg: "#FBF0DA" },
        danger: { DEFAULT: "#B4443B", bg: "#F8E4E1" },
      },
      fontFamily: {
        sans: ['"Inter Variable"', "system-ui", "sans-serif"],
        serif: ['"Fraunces Variable"', "Georgia", "serif"],
      },
      borderRadius: { DEFAULT: "6px", md: "8px", lg: "10px" },
      boxShadow: {
        soft: "0 1px 2px rgba(14,42,71,.04), 0 4px 16px -6px rgba(14,42,71,.08)",
        lift: "0 2px 4px rgba(14,42,71,.05), 0 12px 32px -12px rgba(14,42,71,.18)",
      },
      keyframes: { shimmer: { "100%": { transform: "translateX(100%)" } } },
    },
  },
  plugins: [animate],
};
export default config;
