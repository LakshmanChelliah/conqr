/**
 * App bootstrap: fonts, SEO metadata (conqr.net), Field Ops chrome
 * (header / footer), and theme + feel-pref toggles shared by every route.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { DM_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { FeelPrefToggle } from "@/components/feel-pref-toggle";
import { ThemeFooterToggle } from "@/components/theme-toggle";
import { ThemeBootstrap } from "@/components/theme-bootstrap";

const bodyFont = DM_Sans({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://conqr.net"),
  title: "Conqr: Play the world map with friends",
  description:
    "Classic world-conquest game in your browser: invite friends, roll the dice, and fight for every territory in real time.",
  openGraph: {
    title: "Conqr: Play the world map with friends",
    description:
      "Invite your group, share one link, and play together on the same live map.",
    url: "https://conqr.net",
    siteName: "Conqr",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${bodyFont.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        className="flex min-h-full flex-col text-[color:var(--foreground)]"
        suppressHydrationWarning
      >
        <ThemeBootstrap />
        <header className="shrink-0 border-b border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface)]/90 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6">
            <Link
              href="/"
              className="text-sm font-bold tracking-tight text-[color:var(--ink-strong)] transition-colors hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--wax-red)]"
            >
              Conqr
            </Link>
            <div className="flex items-center gap-2">
              <FeelPrefToggle />
              <ThemeFooterToggle />
            </div>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
