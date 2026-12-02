import type { Metadata } from "next";
import "./globals.css";
import { PlayerProvider } from "../components/PlayerContext";
import GlobalPlayer from "../components/GlobalPlayer";

export const metadata: Metadata = {
  title: "Khutbah | Islamic Media Platform for Malawi",
  description:
    "Discover Islamic preachings (Maulaliki), Friday khutbahs, and teachings from across Malawi. An accessible digital home for Islamic knowledge in audio and video.",
  openGraph: {
    title: "Khutbah | Islamic Media Platform for Malawi",
    description:
      "Discover Islamic preachings, Friday khutbahs, and teachings from across Malawi in audio and video.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased scroll-smooth">
      <body className="min-h-full flex flex-col bg-canvas text-[#171717] font-sans selection:bg-accent-orange/20 selection:text-[#171717]">
        <PlayerProvider>
          {children}
          <GlobalPlayer />
        </PlayerProvider>
      </body>
    </html>
  );
}
