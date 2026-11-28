import type { Metadata, Viewport } from "next";
import { Toaster } from "@/components/client/toast";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://tmtofficial.in"),
  title: {
    default: "TMT OFFICIAL — Free Fire Esports Tournaments India",
    template: "%s · TMT OFFICIAL",
  },
  description:
    "TMT OFFICIAL is a premium Garena Free Fire esports organisation. Compete in daily solo, duo and squad tournaments, climb the leaderboard and win real prize pools.",
  keywords: [
    "TMT OFFICIAL",
    "Free Fire tournament",
    "Free Fire esports India",
    "Garena Free Fire",
    "FF squad tournament",
    "BGMI",
  ],
  openGraph: {
    title: "TMT OFFICIAL — Free Fire Esports",
    description:
      "Premium Free Fire tournaments for Indian players. Daily scrims, verified results, real prize pools.",
    url: "https://tmtofficial.in",
    siteName: "TMT OFFICIAL",
    images: ["/images/hero-arena.jpg"],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "TMT OFFICIAL — Free Fire Esports",
    description: "Premium Free Fire tournaments for Indian players.",
    images: ["/images/hero-arena.jpg"],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#050506",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Inter+Tight:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
