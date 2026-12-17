import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { Inter } from "next/font/google";
import "./globals.css";
import { appName, clientConfig } from "@/config/client";

const inter = Inter({ subsets: ["latin"] });
const seo = clientConfig.seo;
const brandStyle = {
  "--color-primary": clientConfig.branding.primaryColor,
  "--color-primary-hover": clientConfig.branding.primaryColor,
} as CSSProperties;

export const metadata: Metadata = {
  title: seo?.defaultTitle ?? appName,
  description:
    seo?.defaultDescription ??
    "Découvrez nos produits et passez commande en ligne.",
  applicationName: appName,
  icons: { icon: "/branding/favicon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" style={brandStyle}>
      <body className={inter.className}>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-6 py-4">
            <a href="/" className="flex items-center gap-3">
              <Image
                src="/branding/logo-light.svg"
                alt={appName}
                width={168}
                height={45}
                className="h-9 w-auto"
                priority
              />
            </a>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
