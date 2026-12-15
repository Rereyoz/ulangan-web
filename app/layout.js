import { IBM_Plex_Sans, IBM_Plex_Mono, Fraunces } from "next/font/google";
import "./globals.css";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--f-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["500", "600"], variable: "--f-mono", display: "swap" });
const serif = Fraunces({ subsets: ["latin"], weight: ["500", "600"], variable: "--f-serif", display: "swap" });

export const metadata = { title: "Ulangan Online", description: "Ujian berbasis komputer dengan pengawasan", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f6f4ef" };

export default function RootLayout({ children }) {
  return (<html lang="id" className={`${sans.variable} ${mono.variable} ${serif.variable}`}><body>{children}</body></html>);
}
