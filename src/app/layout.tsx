/**
 * App bootstrap: fonts, SEO metadata (conqr.net), Tabletop chrome
 * (header), and theme + feel-pref toggles shared by every route.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Figtree, Lilita_One } from "next/font/google";
import "./globals.css";
import { FeelPrefToggle } from "@/components/feel-pref-toggle";
import { ThemeFooterToggle } from "@/components/theme-toggle";
import { ThemeBootstrap } from "@/components/theme-bootstrap";

const bodyFont = Figtree({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const displayFont = Lilita_One({
  variable: "--font-lilita",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://conqr.net"),
  title: "Conqr.net: Play the world map with friends",
  description:
    "Classic world-conquest game in your browser: invite friends, roll the dice, and fight for every territory in real time.",
  openGraph: {
    title: "Conqr.net: Play the world map with friends",
    description:
      "Invite your group, share one link, and play together on the same live map.",
    url: "https://conqr.net",
    siteName: "Conqr.net",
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
      className={`${bodyFont.variable} ${displayFont.variable} h-full antialiased`}
    >
      <body
        className="flex min-h-full flex-col font-medium"
        suppressHydrationWarning
      >
        <ThemeBootstrap />
        <header className="shrink-0">
          <div className="mx-auto flex h-14 w-full max-w-[88rem] items-center justify-between gap-3 px-4 roomy:h-16 md:px-6">
            <Link
              href="/"
              className="site-logo font-display inline-flex min-h-11 items-center rounded-lg text-3xl leading-none text-felt-ink"
            >
              Conqr.net
            </Link>
            <div className="-mr-2 flex items-center gap-1">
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
