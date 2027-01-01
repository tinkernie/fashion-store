import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import LayoutShell from "@/components/layout-shell";
import HomeBackground from "@/components/home/home-background";
import Providers from "@/app/providers";
import { Toaster } from "@/components/ui/sonner";

const iranyekan = localFont({
  src: [
    { path: "./fonts/IRANYekan-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/IRANYekan-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/IRANYekan-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/IRANYekan-ExtraBold.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-iranyekan",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    template: "%s | ماوی MAVI",
    default: "ماوی (MAVI) | فروشگاه تخصصی مد و پوشاک فاخر",
  },
  description: "فروشگاه تخصصی مد و پوشاک فاخر ماوی (MAVI)؛ جدیدترین کالکشن‌های پوشاک، پیراهن، شومیز، اکسسوری و استایل مدرن زنانه و مردانه",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/icon.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png?v=2", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png?v=2", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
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
      className={`${iranyekan.variable} antialiased`}
    >
      <body className="isolate min-h-screen flex flex-col bg-[#FAFCFE] text-[#0B192C] font-sans selection:bg-[#0082CA] selection:text-white">
        <HomeBackground />
        <Providers>
          <LayoutShell>{children}</LayoutShell>
        </Providers>
        <Toaster 
          position="bottom-center" 
          toastOptions={{
            className: "bg-white border border-sky-100 text-[#0B192C]",
            descriptionClassName: "text-slate-500 font-sans"
          }} 
        />
      </body>
    </html>
  );
}