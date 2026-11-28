import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#050506",
          900: "#08080a",
          850: "#0b0b0e",
          800: "#101014",
          700: "#16161b",
          600: "#1d1d24",
          500: "#26262f",
        },
        ember: {
          50: "#fff1f2",
          200: "#ffc7cd",
          300: "#ff9aa4",
          400: "#ff5566",
          500: "#f5223a",
          600: "#d80f27",
          700: "#ac0a1d",
          800: "#7d0713",
        },
        steel: {
          300: "#c9ccd6",
          400: "#9aa0ae",
          500: "#717784",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        display: ["var(--font-inter-tight)", "Inter Tight", "Inter", "system-ui", "sans-serif"],
      },
      letterSpacing: {
        ultra: "0.42em",
      },
      boxShadow: {
        glow: "0 0 60px -12px rgba(245,34,58,0.55)",
        "glow-sm": "0 0 28px -8px rgba(245,34,58,0.5)",
        panel: "0 24px 80px -32px rgba(0,0,0,0.9)",
      },
      backgroundImage: {
        "metal-line":
          "linear-gradient(100deg, transparent, rgba(255,255,255,0.16) 22%, rgba(255,255,255,0.42) 50%, rgba(255,255,255,0.16) 78%, transparent)",
        "ember-fade": "linear-gradient(180deg, rgba(245,34,58,0.22), transparent 70%)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        floaty: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.9)", opacity: "0.7" },
          "70%": { transform: "scale(1.6)", opacity: "0" },
          "100%": { transform: "scale(1.6)", opacity: "0" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.4s linear infinite",
        floaty: "floaty 6s ease-in-out infinite",
        pulseRing: "pulseRing 2.4s ease-out infinite",
        marquee: "marquee 32s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
