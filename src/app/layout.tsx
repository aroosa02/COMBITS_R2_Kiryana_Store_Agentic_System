import type { Metadata, Viewport } from "next";
import { Fredoka, Plus_Jakarta_Sans, Noto_Naskh_Arabic } from "next/font/google";
import "./globals.css";
import "../styles/kiryana-tokens.css";

const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-body",
});

const notoUrdu = Noto_Naskh_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-urdu",
});

export const metadata: Metadata = {
  title: "Kiryana Dost — Smart Kiryana & Wholesale Order System",
  description:
    "Multi-input WhatsApp ordering, live stock & credit management, and one-tap owner control.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#F4A21E",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fredoka.variable} ${jakarta.variable} ${notoUrdu.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
