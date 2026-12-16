import type { Config } from "tailwindcss";
import { sunrisePreset } from "@omelora/sunrise/tailwind-preset";

// Colors, fonts and spacing all come from Sunrise. To change one, change it there.
const config: Config = {
  // Sunrise ships readonly token tuples; cast for Tailwind's mutable Config type
  presets: [sunrisePreset as unknown as NonNullable<Config["presets"]>[number]],
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
    // Scan Sunrise components so their utility classes are generated
    "./node_modules/@omelora/sunrise/src/**/*.{js,ts,jsx,tsx}",
  ],
  plugins: [],
};

export default config;
