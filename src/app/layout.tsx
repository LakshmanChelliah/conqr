import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body
        className="min-h-full bg-slate-950 text-slate-100 flex flex-col"
        suppressHydrationWarning
      >
        <header className="shrink-0 border-b border-white/10 bg-slate-950/90 shadow-[0_1px_0_rgba(34,211,238,0.06)] backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-center px-4 py-3.5 md:px-6">
            <Link
              href="/"
              className="text-center font-mono text-xs font-semibold uppercase tracking-[0.45em] text-cyan-400/95 transition-colors hover:text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400/60"
            >
              Conqr
            </Link>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
