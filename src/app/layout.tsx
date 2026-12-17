import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { isConnected } from "@/lib/supabase/server";
import "./globals.css";

// Every page shows who is signed in, so pages are rendered per visitor, never cached.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Velour · Verified companions in Brisbane and the Gold Coast", template: "%s · Velour" },
  description: "Browse ID-verified independents and agencies, or post a private request and let verified companions reach out.",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink text-cream antialiased">
        {!isConnected && (
          <div className="bg-gold px-4 py-2 text-center text-[13px] font-medium text-ink">
            Preview mode: showing sample profiles until the database is connected.
          </div>
        )}
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
