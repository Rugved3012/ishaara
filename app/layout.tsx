import type { Metadata, Viewport } from "next";
import { Anek_Latin, Mukta } from "next/font/google";
import Nav from "@/components/Nav";
import "./globals.css";

const anek = Anek_Latin({ variable: "--font-anek", subsets: ["latin"], axes: ["wdth"] });
const mukta = Mukta({ variable: "--font-mukta", subsets: ["latin", "devanagari"], weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://ishaara-amber.vercel.app"),
  title: { default: "Ishaara: learn Indian Sign Language with your webcam", template: "%s | Ishaara" },
  description:
    "Learn the Indian Sign Language alphabet and numbers, practise with live finger-by-finger feedback from your webcam, and spell words out loud. Everything runs on your device.",
  applicationName: "Ishaara",
  openGraph: {
    type: "website",
    siteName: "Ishaara",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#1c2566" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${anek.variable} ${mukta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-neel focus:px-4 focus:py-2 focus:text-paper">
          Skip to content
        </a>
        <Nav />
        <main id="main" className="flex-1">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-sm text-slate sm:flex-row sm:items-center sm:justify-between">
            <p>
              Project 07/60 in the Nikita &amp; Rugved series.{" "}
              <a className="font-semibold text-neel underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel" href="https://nikita-rugved.vercel.app">
                All our projects
              </a>
            </p>
            <p>Ishaara helps you start learning. It doesn&apos;t replace learning from Deaf teachers.</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
