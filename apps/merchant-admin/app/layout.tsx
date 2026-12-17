import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { appConfig, clientConfig } from "@/config/client";

const inter = Inter({ subsets: ["latin"] });
const seo = clientConfig.seo;
const brandStyle = {
  "--color-primary": clientConfig.branding.primaryColor,
  "--color-primary-hover": clientConfig.branding.primaryColor,
} as CSSProperties;

export const metadata: Metadata = {
  title: appConfig.name,
  description: `${seo?.defaultDescription ?? appConfig.name}`,
  applicationName: appConfig.name,
  icons: { icon: "/branding/favicon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" style={brandStyle}>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
