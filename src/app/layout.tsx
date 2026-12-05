import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VENOM SYMBIOTE: MOBILE STREET CHAOS 2",
  description: "A 3D mobile action-adventure sequel. Bond with the symbiote, rampage through the city and face Venom 1.",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Street Chaos 2" },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#05030a",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
