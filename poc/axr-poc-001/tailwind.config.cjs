const path = require("node:path");
const { heroui } = require("@heroui/theme");

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  corePlugins: {
    preflight: false,
  },
  content: [
    path.resolve(__dirname, "src/components/studio/kits/HeroUiStudioKit.tsx"),
    path.resolve(
      __dirname,
      "node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}"
    ),
  ],
  theme: {
    extend: {},
  },
  plugins: [heroui()],
};
