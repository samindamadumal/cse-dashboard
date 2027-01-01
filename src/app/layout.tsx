import type { Metadata, Viewport } from "next";
import "./globals.css";
import Link from "next/link";
import AddCompanyModal from "@/components/AddCompanyModal";
import { BarChart3, Layers, Search } from "lucide-react";

export const viewport: Viewport = {
  themeColor: "#020617",
  colorScheme: "dark",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "CSE Pulse",
  description: "Fundamental analysis & daily valuation screener for the Colombo Stock Exchange",
  appleWebApp: {
    capable: true,
    title: "CSE Pulse",
    statusBarStyle: "black-translucent",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <div className="flex items-center gap-6">
              <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
                <BarChart3 className="h-5 w-5 text-emerald-500" />
                CSE<span className="text-emerald-400">Pulse</span>
              </Link>
              <nav className="hidden items-center gap-4 text-sm text-slate-300 sm:flex">
                <Link href="/" className="flex items-center gap-1.5 hover:text-white transition">
                  <Search className="h-4 w-4" /> Screener
                </Link>
                <Link href="/compare" className="flex items-center gap-1.5 hover:text-white transition">
                  <Layers className="h-4 w-4" /> Compare Peers
                </Link>
              </nav>
            </div>
            <AddCompanyModal />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}