import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "B&B Baustellenordner", template: "%s | B&B Baustellenordner" },
  description: "Digitaler Baustellenordner der B&B Schadstoffsanierung.",
  robots: { index: false, follow: false },
  icons: { icon: "/bb-mark.png", apple: "/bb-mark.png" },
  appleWebApp: { capable: true, title: "Baustellenordner", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f2f2f7" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de-CH">
      <body>{children}</body>
    </html>
  );
}
