import type { Metadata } from "next";
import { DM_Sans, Lilita_One, Space_Mono } from "next/font/google";
import { APP_NAME } from "@quizblast/shared";
import { GrainOverlay } from "@/components/fx/GrainOverlay";
import { SoundToggle } from "@/components/ui/SoundToggle";
import "./globals.css";

const lilita = Lilita_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-lilita",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-dm-sans",
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} — Live Party Quiz`,
  description: "Got a code? Slam it in and race the clock.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${lilita.variable} ${dmSans.variable} ${spaceMono.variable}`}>
      <body className="min-h-screen bg-paper font-sans text-ink antialiased selection:bg-sun selection:text-ink">
        <GrainOverlay />
        {children}
        <SoundToggle />
      </body>
    </html>
  );
}
