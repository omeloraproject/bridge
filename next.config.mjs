/** @type {import('next').NextConfig} */
const nextConfig = {
  // Sunrise ships TypeScript source; transpile it for the Next.js bundler
  transpilePackages: ["@omelora/sunrise"],
  // PDFs are drawn on the server with these fonts, which nothing imports.
  outputFileTracingIncludes: { "/**": ["./node_modules/@expo-google-fonts/noto-sans/400Regular/*.ttf", "./node_modules/@expo-google-fonts/noto-sans/700Bold/*.ttf"] },
  serverExternalPackages: ["pdfkit"],
  // Going back to a page opened in the last half minute is instant. Saving anything drops those copies (src/lib/clubs/action.ts).
  experimental: { staleTimes: { dynamic: 30, static: 60 } },
};

export default nextConfig;
