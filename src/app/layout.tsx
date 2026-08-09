import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KTools - Monitor & Manage Facebook Advertising",
  description: "Professional dashboard for monitoring and managing Facebook Ads accounts, campaigns, and performance metrics.",
  keywords: ["Facebook Ads", "Dashboard", "Advertising", "Marketing", "Analytics", "Campaign Management"],
  authors: [{ name: "Albas" }],
  icons: {
    icon: "/logo.svg",
  },
  openGraph: {
    title: "OtoAds",
    description: "Professional Facebook Ads monitoring dashboard",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground min-h-screen`}
      >
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
