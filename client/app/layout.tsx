import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Noto_Sans_Devanagari } from "next/font/google";
import { Suspense } from "react";
import { I18nProvider } from "@/components/I18nProvider";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-noto-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700", "800"],
});

export const viewport: Viewport = {
  themeColor: "#1b5e38",
};

export const metadata: Metadata = {
  applicationName: "AgriFarm",
  title: "AgriFarm — बालीमा समस्या? फोटो पठाउनुहोस्",
  description:
    "बाली वा पशुपन्छीको फोटो पठाएर तुरुन्त AI सल्लाह पाउनुहोस्, वा प्रमाणित कृषि प्रविधिज्ञसँग परामर्श गर्नुहोस्।",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AgriFarm",
  },
  icons: {
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ne"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${notoDevanagari.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-background text-foreground"
      >
        <ServiceWorkerRegister />
        <Suspense fallback={null}>
          <I18nProvider>
            {children}
            <PwaInstallPrompt />
          </I18nProvider>
        </Suspense>
      </body>
    </html>
  );
}
