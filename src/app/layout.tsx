// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600"],
});

function resolveMetadataBase(): URL {
  const raw = process.env.APP_URL?.trim();
  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // Fall back to localhost when APP_URL is not a valid absolute URL.
    }
  }
  return new URL("http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: "Ação entre Amigos — Campanhas da Igreja",
  description:
    "Escolha seus Números e acompanhe as Campanhas de arrecadação da igreja.",
  openGraph: {
    siteName: "Ação entre Amigos",
    locale: "pt_BR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${plusJakarta.variable} ${inter.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <header className="border-b border-[#E2E8E2] bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#122620] hover:text-[#166534]"
            >
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#166534] text-sm font-bold text-white"
              >
                AJ
              </span>
              <span>Ação entre Amigos</span>
            </Link>
            <nav
              aria-label="Navegação principal"
              className="flex items-center gap-2 text-sm font-medium text-[#4B5D56]"
            >
              <Link
                href="/"
                className="rounded-md px-3 py-1.5 hover:bg-[#F8F9F6] hover:text-[#122620]"
              >
                Campanhas ativas
              </Link>
              <Link
                href="/meus-numeros"
                className="rounded-md px-3 py-1.5 hover:bg-[#F8F9F6] hover:text-[#122620]"
              >
                Meus Números
              </Link>
              <Link
                href="/organizador"
                className="rounded-md px-3 py-1.5 text-[#4B5D56] hover:bg-[#F8F9F6] hover:text-[#122620]"
              >
                Painel do Organizador
              </Link>
            </nav>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-[#E2E8E2] bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-[#4B5D56] sm:px-6">
            <span>Ação entre Amigos</span>
            <span>
              Desenvolvido por{" "}
              <a
                href="https://github.com/SaruAkaza"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#122620] hover:text-[#166534] hover:underline"
              >
                Matheus Izaias (@SaruAkaza)
              </a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
