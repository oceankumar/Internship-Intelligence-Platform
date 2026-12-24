import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { Shell } from "../components/shell";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-schibsted", display: "swap" });
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";
const description = "Upload your résumé once. InternAI reads it against tens of thousands of open internships and jobs, ranks the ones that fit, and shows you exactly why.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "InternAI: internships and jobs matched to your résumé", template: "%s · InternAI" },
  description,
  openGraph: { title: "InternAI", description, type: "website", siteName: "InternAI" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f4f2" }, { media: "(prefers-color-scheme: dark)", color: "#111315" }], viewportFit: "cover" };

// Runs before paint so a saved dark theme never flashes light.
const theme = `try{var t=localStorage.getItem("internai.theme");document.documentElement.dataset.theme=t||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={schibsted.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
