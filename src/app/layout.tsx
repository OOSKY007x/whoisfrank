import type { Metadata, Viewport } from "next";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/400-italic.css";
import "./globals.css";
import { profile } from "@/content";

export const metadata: Metadata = {
  title: `${profile.displayName.charAt(0)}${profile.displayName.slice(1).toLowerCase()} | Case file ${profile.caseNo}`,
  description: `${profile.displayName.charAt(0)}${profile.displayName.slice(1).toLowerCase()}, ${profile.role}. An investigation in five exhibits.`,
};

export const viewport: Viewport = {
  themeColor: "#1c1b18",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
