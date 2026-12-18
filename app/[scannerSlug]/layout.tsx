import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { isScannerSlug } from "@/lib/scannerSlug";
import Navbar from "@/components/2027/layout/Navbar";
import Footer from "@/components/2027/layout/Footer";
import { ServiceWorkerRegistration } from "@/app/components/ServiceWorkerRegistration";

export const metadata: Metadata = {
  title: "ICAA Ops",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  icons: {
    apple: "/pwa/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#151510",
};

/**
 * Staff app shell shared by the meal scanner, the admin dashboard and the
 * login page. Every route under the secret slug 404s unless the slug matches
 * SCANNER_SLUG, so `/admin`, `/anything/login` etc. reveal nothing.
 */
export default async function StaffLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ scannerSlug: string }>;
}) {
  const { scannerSlug } = await params;
  if (!isScannerSlug(scannerSlug)) {
    notFound();
  }

  return (
    // Bottom padding on < lg keeps the footer clear of the app-style tab bar
    <div className="flex flex-col min-h-screen bg-paper text-ink font-sans pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <Navbar />
      {/* pt-24 on mobile, pt-32 on desktop clears the fixed Navbar */}
      <main className="flex-1 flex flex-col pt-24 md:pt-32 pb-10 md:pb-16">
        {children}
      </main>
      <Footer />
      <ServiceWorkerRegistration />
    </div>
  );
}
