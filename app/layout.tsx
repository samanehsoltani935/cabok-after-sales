export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import type { Metadata } from "next";
import localFont from "next/font/local";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import FloatingSupport from "@/components/site/FloatingSupport";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const roboto = localFont({
  src: "./fonts/roboto/files/roboto-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-roboto",
  display: "swap",
});

const vazirmatn = localFont({
  src: "./fonts/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-vazirmatn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "سیستم خدمات پس از فروش | کابوک طب",
  description:
    "سیستم خدمات پس از فروش دستگاه لیزر پوست — ثبت، پیگیری و مدیریت درخواست‌های سرویس",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${roboto.variable} ${vazirmatn.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-white font-persian text-gray-800 antialiased">
        <ToastProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <FloatingSupport />
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}

