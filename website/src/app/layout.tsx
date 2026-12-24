import type { Metadata } from "next";
import { Geist, Geist_Mono, Urbanist } from "next/font/google";
import { LenisProvider } from "@/components/lenis-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Zyper — Always-On Windows Desktop & Voice AI Agent",
  description:
    "Say 'Hyy Zypee' or press Ctrl+Shift+Z from anywhere on Windows to launch apps, arrange workspaces, automate desktop UIs, and control Chrome.",
  icons: {
    icon: "/icon.png",
    shortcut: "/icon.png",
    apple: "/icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${urbanist.variable} dark h-full`}
    >
      <body className="min-h-full overflow-x-hidden bg-black font-sans text-zinc-50 antialiased">
        <LenisProvider>{children}</LenisProvider>
      </body>
    </html>
  );
}
