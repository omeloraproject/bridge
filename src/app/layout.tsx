import type { Metadata } from "next";
import { Inter, Sora } from "next/font/google";
import Script from "next/script";
import NextTopLoader from "nextjs-toploader";
import { AuthSessionProvider } from "@/components/AuthSessionProvider";
import { ToastProvider } from "@/components/ToastProvider";
import "@omelora/sunrise/sunrise.css";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});
/** Lead paragraphs only. Everything else is Inter. */
const sora = Sora({ subsets: ["latin"], display: "swap", variable: "--font-sora" });

export const metadata: Metadata = {
  title: {
    default: "Home - Bridge",
    template: "%s - Bridge",
  },
  description:
    "Run your club's fundraisers, find volunteer activities, and see what you made possible.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body className="antialiased">
        {process.env.NODE_ENV === "development" && (
          <Script
            src="https://unpkg.com/react-scan@0.5.7/dist/auto.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
          />
        )}
        <NextTopLoader
          color="#0094ff"
          height={3}
          showSpinner={false}
          crawl
          speed={200}
          shadow={false}
        />
        <AuthSessionProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
