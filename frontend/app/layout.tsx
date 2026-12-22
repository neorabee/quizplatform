import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Figtree, Space_Mono } from "next/font/google";
import { APP_NAME } from "@quizblast/shared";
import { AmbientBackdrop } from "@/components/fx/AmbientBackdrop";
import { DynamicBackdrop } from "@/components/fx/DynamicBackdrop";
import { GrainOverlay } from "@/components/fx/GrainOverlay";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { SoundToggle } from "@/components/ui/SoundToggle";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-figtree",
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${APP_NAME} - Live Party Quiz`,
  description: "Got a code? Punch it in and race the clock.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080513",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${bricolage.variable} ${figtree.variable} ${spaceMono.variable}`}>
      <body className="relative min-h-screen bg-void font-sans text-ink antialiased selection:bg-[#ff4d9d]/50 selection:text-white">
        <DynamicBackdrop />
        <AmbientBackdrop />
        <GrainOverlay />
        <AuthProvider>{children}</AuthProvider>
        <SoundToggle />
      </body>
    </html>
  );
}
