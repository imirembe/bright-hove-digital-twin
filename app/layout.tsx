import type { Metadata } from "next";
import "./globals.css";
import "./resident.css";
import "../public/vendor/maplibre/maplibre-gl.css";
import "./city-map.css";

export const metadata: Metadata = {
  title: "Brighton & Hove · City in view",
  description: "Discover today's events, activities and public updates in Brighton & Hove. Search by interest, place and date, with clear category icons, source links and city project timelines.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
