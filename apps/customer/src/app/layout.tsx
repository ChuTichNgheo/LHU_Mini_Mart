import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import Script from "next/script";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { ApiClientProvider } from "@/components/api-provider";
import { AppShell } from "@/components/app-shell";
import { AiChatWidget } from "@/features/ai-assistant/ai-chat-widget";
import { AuthProvider } from "@/features/auth/auth-context";
import { CampusPickerProvider } from "@/features/campus-map/campus-picker-context";
import { CartProvider } from "@/features/cart/cart-context";
import { FeatureFlagsProvider } from "@/features/config/feature-flags-context";
import { fetchFeatureFlagsServer } from "@/lib/seo-server";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const gaId = process.env.NEXT_PUBLIC_GA_ID;
const clarityId = process.env.NEXT_PUBLIC_CLARITY_ID;
const gscVerification = process.env.NEXT_PUBLIC_GSC_VERIFICATION;

const SPECULATION_RULES = JSON.stringify({
  prefetch: [
    {
      where: {
        and: [
          { href_matches: "/*" },
          { not: { href_matches: "/api/*" } },
          { not: { href_matches: "/checkout" } },
          { not: { href_matches: "/orders" } },
          { not: { href_matches: "/auth" } },
        ],
      },
      eagerness: "moderate",
    },
  ],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "LHU Mini Mart — Siêu thị & Đồ ăn Sinh viên ĐH Lạc Hồng",
    template: "%s | LHU Mini Mart",
  },
  description:
    "Nền tảng đặt đồ ăn theo đợt giá gốc tại quán, nước uống, đồ ăn vặt và đồ dùng học tập giao tận 9 cơ sở Đại học Lạc Hồng.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-48x48.png", type: "image/png", sizes: "48x48" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: siteUrl,
    siteName: "LHU Mini Mart",
    title: "LHU Mini Mart — Siêu thị & Đồ ăn Sinh viên ĐH Lạc Hồng",
    description:
      "Đặt hàng đa ngành nhanh gọn, nhận tại trạm ngăn A–F quanh LHU với giá gốc tại quán.",
  },
  twitter: {
    card: "summary_large_image",
    title: "LHU Mini Mart — Siêu thị & Đồ ăn Sinh viên ĐH Lạc Hồng",
    description:
      "Đặt đồ ăn giá gốc tại quán 0% đội giá, giao theo đợt tới 9 cơ sở Đại học Lạc Hồng.",
  },
  verification: gscVerification ? { google: gscVerification } : undefined,
};

export const viewport: Viewport = {
  themeColor: "#0A4396",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const initialFlags = await fetchFeatureFlagsServer();

  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body>
        <ApiClientProvider>
          <FeatureFlagsProvider initialFlags={initialFlags}>
            <AuthProvider>
              <CartProvider>
                <CampusPickerProvider>
                  <AppShell>{children}</AppShell>
                  <AiChatWidget />
                </CampusPickerProvider>
                <Toaster
                  position="top-center"
                  toastOptions={{
                    style: {
                      background: "#0A4396",
                      color: "#FFFFFF",
                      border: "1px solid #08357A",
                      borderRadius: "9999px",
                      fontSize: "13px",
                      fontWeight: 600,
                    },
                  }}
                />
              </CartProvider>
            </AuthProvider>
          </FeatureFlagsProvider>
        </ApiClientProvider>

        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{ __html: SPECULATION_RULES }}
        />

        {gaId ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
            </Script>
          </>
        ) : null}

        {clarityId ? (
          <Script id="clarity-init" strategy="afterInteractive">
            {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`}
          </Script>
        ) : null}
      </body>
    </html>
  );
}
