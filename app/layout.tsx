import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import "./globals.css";

const text = Hanken_Grotesk({ variable: "--font-text", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "B&B Baustellenordner", template: "%s | B&B Baustellenordner" },
  description: "Digitaler Baustellenordner der B&B Schadstoffsanierung.",
  robots: { index: false, follow: false },
  icons: { icon: "/bb-mark.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de-CH" className={text.variable}>
      <body>{children}</body>
    </html>
  );
}
