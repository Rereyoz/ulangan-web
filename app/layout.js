import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], display: "swap" });

export const metadata = { title: "Ulangan Online · CBT Anti-Curang", description: "Ujian berbasis komputer dengan pengawasan anti-curang", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#4338ca" };

export default function RootLayout({ children }) {
  return (<html lang="id"><body className={font.className}>{children}</body></html>);
}
