import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Dental Care — Private dental practice", template: "%s · Dental Care" },
  description: "Book an appointment at one of three dental chambers. Gentle, precise dental care.",
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { themeColor: "#0E2A47", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-center" toastOptions={{ classNames: { toast: "!rounded-md !border-line !shadow-lift" } }} />
      </body>
    </html>
  );
}
