import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Pitch It brand palette
        "pitch-blue": "#4A90E2",
        "pitch-green": "#50E3C2",
        "pitch-red": "#FF4136",
        "pitch-orange": "#FF851B",

        // Light-theme semantic surfaces
        background: {
          primary: "#ffffff",
          secondary: colors.zinc[50],
          muted: colors.zinc[50],
        },

        // Border intent tokens
        border: {
          DEFAULT: colors.zinc[200],
          hover: colors.zinc[300],
        },

        // Light-theme global remaps for dark utility tokens
        // (so remaining `bg-zinc-950`, `bg-slate-900`, and `bg-black` render as light surfaces)
        zinc: {
          950: "#ffffff",
          900: "#ffffff",
          400: colors.zinc[500],
        },
        slate: {
          900: "#ffffff",
        },
        black: "#ffffff",
      },
      borderColor: {
        DEFAULT: colors.zinc[200],
      },
      borderRadius: {
        // Make `rounded` chunky and soft by default.
        DEFAULT: "1rem",
        sm: "0.875rem",
        md: "1rem",
        lg: "1.25rem",
        xl: "1.5rem",
        "2xl": "1.5rem",
        "3xl": "2rem",
      },
      boxShadow: {
        playful: "0 10px 25px -5px rgba(0, 0, 0, 0.05)",
      },
    },
  },
};

export default config;
