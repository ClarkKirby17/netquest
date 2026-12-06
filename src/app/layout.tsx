import type { Metadata } from "next";
import { Space_Grotesk, Inter, JetBrains_Mono } from "next/font/google";
import { Suspense } from "react";
import NavProgress from "@/components/app/NavProgress";
import ClientPrefs from "@/components/app/ClientPrefs";
import "./globals.css";

const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-src",
  display: "swap" });
const body = Inter({
  subsets: ["latin"],
  variable: "--font-body-src",
  display: "swap" });
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-src",
  display: "swap" });

export const metadata: Metadata = {
  title: "NetQuest — learn networking by playing it",
  description:
    "A gamified networking academy: guided modules, graded game assessments, an arcade of networking games, and live class leaderboards." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable} ${mono.variable}`}>
        {/* useSearchParams needs a Suspense boundary. */}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        <ClientPrefs />
        {children}
      </body>
    </html>
  );
}
