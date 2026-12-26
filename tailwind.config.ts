import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: "#F8F8F0",
        pine: "#103830",
        sage: "#E8F0E0",
        lime: "#D0E870",
        moss: "#68756D",
        mist: "#DFE4DA",
        brand: {
          50: "#E8F0E0",
          100: "#D0E870",
          500: "#103830",
          600: "#103830",
          700: "#0C2C26",
          900: "#103830",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
      },
      borderRadius: {
        editorial: "18px",
        arch: "120px",
      },
      maxWidth: {
        editorial: "1440px",
      },
    },
  },
  plugins: [],
};

export default config;
