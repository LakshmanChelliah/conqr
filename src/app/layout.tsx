import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono, IM_Fell_English_SC, EB_Garamond } from "next/font/google";
import "./globals.css";
import { FeelPrefToggle } from "@/components/feel-pref-toggle";
import { ThemeFooterToggle } from "@/components/theme-toggle";
import { ThemeBootstrap } from "@/components/theme-bootstrap";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Hand-drawn display face used for chrome / headings under the parchment theme. */
const displayFont = IM_Fell_English_SC({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400"],
});

/** Body face under parchment — Garamond keeps long passages readable while
 *  still feeling at home alongside the hand-set display face. */
const bodyFont = EB_Garamond({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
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
      data-theme="parchment"
      className={`${geistSans.variable} ${geistMono.variable} ${displayFont.variable} ${bodyFont.variable} h-full antialiased`}
    >
      <body
        className="min-h-full flex flex-col text-[color:var(--foreground)]"
        suppressHydrationWarning
      >
        <ThemeBootstrap />
        <header className="shrink-0 border-b border-[color:var(--paper-stroke)] bg-[color:var(--parchment-deep)]/85 backdrop-blur-sm shadow-[0_1px_0_rgba(160,120,40,0.25)]">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 md:px-6">
            <Link
              href="/"
              className="font-mono text-xs font-semibold uppercase tracking-[0.45em] text-[color:var(--ink-strong)] transition-colors hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[color:var(--wax-gold)]"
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
