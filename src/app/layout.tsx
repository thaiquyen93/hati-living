import GlobalNavigation from "@/components/livo-navigation/GlobalNavigation";
import { WorkspaceManifest } from "./workspace-manifest";

import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import "./hati-ui.css";
// LIVO_EXEC_NEWS_V1
import {NewsPopupGate} from '@/components/livo-news/News';
import "@/components/livo-system-theme/system-theme.css";
import SystemTheme from "@/components/livo-system-theme/SystemTheme";
import {resolveSeason,savedTheme} from "@/lib/livo-season";


const inter = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800", "900"], display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  verification: { google: "NJ8A7x5qbPGXAqJe2oHuw4pQggf8zAmZAfhhQ5_RiTM" },
  title: "Hati Living",
  description: "Hệ thống quản lý phòng cho thuê và đội ngũ kinh doanh",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-livo-system-season={resolveSeason()} data-livo-system-strength={savedTheme.strength??"soft"} suppressHydrationWarning>
      <body className={`${inter.className} ${inter.variable} antialiased`}>
        <WorkspaceManifest />
        <SystemTheme/>
        <GlobalNavigation />
        {children}
        <NewsPopupGate/>
      </body>
    </html>
  );
}


