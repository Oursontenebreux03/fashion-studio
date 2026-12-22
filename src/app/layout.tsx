import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { AppBootstrap } from "@/components/layout/AppBootstrap";
import { BottomNav } from "@/components/layout/BottomNav";
import { GarmentDrop } from "@/features/wardrobe/GarmentDrop";
import { ToastProvider } from "@/components/ui/Toast";
import { LANGUAGE_BOOT_SCRIPT } from "@/lib/i18n";
import { LanguageGate } from "@/lib/i18n/LanguageGate";
import { THEME_BOOT_SCRIPT, THEME_COLORS } from "@/lib/theme";
import "./globals.css";

// Les polices sont téléchargées au moment du build puis intégrées à l'app :
// aucune requête vers Google une fois installée (fonctionne hors ligne).
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const metadata: Metadata = {
  title: "The Personal Fashion Studio",
  description: "Votre dressing numérique personnel — tenues, style et organisation, même hors connexion.",
  applicationName: "Fashion Studio",
  manifest: `${basePath}/manifest.webmanifest`,
  appleWebApp: {
    capable: true,
    title: "Fashion Studio",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning : les attributs data-theme et data-lang-pending sont posés avant React par le script ci-dessous.
    <html lang="fr" className={`${cormorant.variable} ${dmSans.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT + LANGUAGE_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-dvh">
        <LanguageGate>
          <ToastProvider>
            <AppBootstrap />
            {children}
            <BottomNav />
            <GarmentDrop />
          </ToastProvider>
        </LanguageGate>
      </body>
    </html>
  );
}
