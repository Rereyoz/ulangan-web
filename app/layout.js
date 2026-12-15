import "./globals.css";
export const metadata = { title: "Ulangan Online", description: "Ujian online dengan pengawasan anti-curang", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({ children }) {
  return (<html lang="id"><body>{children}</body></html>);
}
