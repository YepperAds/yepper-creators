export const dynamic = 'force-dynamic';
import type { Metadata, Viewport } from "next";
import { Inter, Bricolage_Grotesque, Poppins } from "next/font/google";
import "./globals.css";
import Script from 'next/script';

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

// Bold display font for big headlines (homepage hero, dashboard section titles).
const bricolage = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    template: "%s | Yepper",
    default: "Yepper",
  },
  description: "Yepper. Everything you need, in one place.",
  manifest: "/manifest.webmanifest",
  // Plain static file under /public, not the app/icon.png convention;
  // Vercel's build adapter mishandles the synthetic route Next generates
  // for that convention (tries to lstat it as a route folder and fails
  // with ENOTDIR). Referencing a public/ file explicitly sidesteps that
  // entirely since it's served as a static asset, no route generated.
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Yepper" },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0C",
};

import BackendWarmup from "@/app/_components/BackendWarmup";
import QueryProviders from "@/app/(adsense)/providers";
import PWARegister from "@/app/_components/PWARegister";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${bricolage.variable} ${poppins.variable} h-full antialiased`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var c=document.cookie.match(/(?:^|; )yepper-theme=([^;]*)/);var s=c?decodeURIComponent(c[1]):null;if(s!=='light'&&s!=='dark'){try{s=localStorage.getItem('yepper-theme')}catch(e){}}if(s!=='light'&&s!=='dark'){s=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=s}catch(e){document.documentElement.dataset.theme='light'}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col font-(--font-inter)">
        <QueryProviders>
          <BackendWarmup />
          <PWARegister />
          {children}
          <Script src="https://yepper-creators-api.onrender.com/api/p/site/e312fc08-ec44-4022-9ed0-089e33628499" async strategy="afterInteractive" />
        </QueryProviders>
      </body>
    </html>
  );
}
