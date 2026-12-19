import type { Metadata } from "next";
import { APP_NAME } from "@quizblast/shared";
import "./globals.css";

export const metadata: Metadata = {
  title: `${APP_NAME} — Live Party Quiz`,
  description: "Slam in a 6-digit code and race the clock.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper text-ink antialiased selection:bg-sun selection:text-ink">
        {children}
      </body>
    </html>
  );
}
