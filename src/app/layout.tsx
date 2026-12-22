// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

// Fontes instaladas como pacote: o build não depende do Google Fonts.
const bricolage = localFont({
  src: "../../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "200 800",
});

const dmSans = localFont({
  src: "../../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  variable: "--font-sans",
  weight: "100 1000",
});

const jetbrainsMono = localFont({
  src: "../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-mono",
  weight: "100 800",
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

const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Sorteiaê";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: `${APP_NAME} — Campanhas e Ações entre Amigos`,
  description:
    "Escolha seus números e acompanhe campanhas de arrecadação e ações entre amigos.",
  openGraph: {
    siteName: APP_NAME,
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
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="flex min-h-screen flex-col antialiased">
        <header className="sticky top-0 z-20 border-b border-[#DCE3DC] bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-3 sm:px-6 sm:py-3.5">
            <Link
              href="/"
              className="group flex shrink-0 items-center gap-2.5 text-[#0F231B]"
            >
              <span
                aria-hidden="true"
                className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#146C43]/20 bg-[#146C43] font-mono text-xs font-bold tracking-tight text-white shadow-xs transition-colors group-hover:bg-[#0F5434] sm:h-9 sm:w-9"
              >
                {APP_NAME.slice(0, 2).toUpperCase()}
              </span>
              <span className="whitespace-nowrap font-[family-name:var(--font-display)] text-base font-bold tracking-tight text-[#0F231B] transition-colors group-hover:text-[#146C43] sm:text-lg">
                {APP_NAME}
              </span>
            </Link>
            <nav
              aria-label="Navegação principal"
              className="flex w-full items-center justify-between gap-1 text-xs font-medium text-[#4C6057] sm:w-auto sm:justify-end sm:gap-2 sm:text-sm"
            >
              <Link
                href="/"
                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[#EEF2ED] hover:text-[#0F231B] sm:px-3"
              >
                Campanhas
              </Link>
              <Link
                href="/meus-numeros"
                className="whitespace-nowrap rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[#EEF2ED] hover:text-[#0F231B] sm:px-3"
              >
                Meus Números
              </Link>
              <Link
                href="/organizador"
                className="whitespace-nowrap rounded-lg border border-[#DCE3DC] bg-[#F4F6F3] px-2.5 py-1.5 font-semibold text-[#0F231B] transition-colors hover:border-[#B8C7BC] hover:bg-white sm:px-3"
              >
                Organizador
              </Link>
              <ThemeToggle />
            </nav>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <footer className="border-t border-[#DCE3DC] bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[#4C6057] sm:px-6">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold text-[#0F231B]">{APP_NAME}</span>
              <Link href="/termos" className="hover:text-[#146C43] hover:underline">
                Termos de Uso
              </Link>
              <Link href="/privacidade" className="hover:text-[#146C43] hover:underline">
                Privacidade (LGPD)
              </Link>
            </div>
            <span>
              Desenvolvido por{" "}
              <a
                href="https://github.com/SaruAkaza"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#0F231B] hover:text-[#146C43] hover:underline"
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
