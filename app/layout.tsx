import type { Metadata } from "next";
import {
  Instrument_Sans,
  Noto_Sans_Arabic,
  Red_Hat_Mono,
  Wix_Madefor_Display,
} from "next/font/google";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
});

const wixMadeforDisplay = Wix_Madefor_Display({
  variable: "--font-wix-madefor-display",
  subsets: ["latin"],
});

const notoSansArabic = Noto_Sans_Arabic({
  variable: "--font-noto-sans-arabic",
  subsets: ["arabic", "latin"],
});

const redHatMono = Red_Hat_Mono({
  variable: "--font-red-hat-mono",
  subsets: ["latin"],
});

export const viewport = { themeColor: "#172554" };

export const metadata: Metadata = {
  title: "Fidigo | Fidélisez vos clients",
  description: "La fidélité client, simplement.",
  applicationName: "Fidigo",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Fidigo", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/logo-symbole-only.svg", type: "image/svg+xml" }],
    shortcut: ["/logo-symbole-only.svg"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      dir="ltr"
      className={`${instrumentSans.variable} ${wixMadeforDisplay.variable} ${notoSansArabic.variable} ${redHatMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
