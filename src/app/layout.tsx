import type { Metadata, Viewport } from "next";
import "./globals.css";
import type { ReactNode } from "react";
import { AppProvider } from "@/components/AppProvider";
import AppShell from "@/components/AppShell";
import { SPLASH_SCRIPT } from "@/lib/splash";

export const metadata: Metadata = {
  title: "QFree Clinics",
  description: "No more waiting in the clinic. Take a token on your phone and come when it is your turn.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/icon.svg", apple: "/brand/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "QFree Clinics", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0d5c63",
  viewportFit: "cover",
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: SPLASH_SCRIPT }} />
        <AppProvider>{children}</AppProvider>
        <AppShell />
      </body>
    </html>
  );
}
