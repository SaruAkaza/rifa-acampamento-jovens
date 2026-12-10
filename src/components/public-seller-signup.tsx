"use client";

import { useState } from "react";
import type { CampaignSellerItem } from "@/core/client";

interface PublicSellerSignupProps {
  campaignSlug: string;
}

export function PublicSellerSignup({ campaignSlug }: PublicSellerSignupProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSeller, setCreatedSeller] = useState<CampaignSellerItem | null>(null);
  const [copied, setCopied] = useState(false);

  const referralPath = createdSeller
    ? `/campanhas/${campaignSlug}?ref=${encodeURIComponent(createdSeller.code)}`
    : "";

  function handleCopy() {
    if (!referralPath) return;
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "";
    const fullUrl = `${origin}${referralPath}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      });
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(
        `/api/campanhas/${encodeURIComponent(campaignSlug)}/vendedores`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        seller?: CampaignSellerItem;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.seller) {
        setError(payload?.error?.message ?? "Não foi possível gerar seu link agora.");
        return;
      }

      setCreatedSeller(payload.seller);
      setName("");
    } catch {
      setError("Falha de conexão ao cadastrar vendedor.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-t border-[#DCE3DC] pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-[#0F231B]">Quer ajudar a divulgar?</h2>
          <p className="text-xs text-[#4C6057]">
            Cadastre seu nome e sobrenome para gerar seu link exclusivo de vendedor.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="rounded-lg border border-[#146C43]/35 bg-[#E6F4EC] px-3 py-1.5 text-xs font-semibold text-[#0F5434] hover:bg-[#D5EDD9]"
        >
          {open ? "Fechar" : "Gerar meu link de vendedor"}
        </button>
      </div>

      {open ? (
        <div className="mt-3 rounded-xl border border-[#DCE3DC] bg-[#F8F9F6] p-3.5">
          {createdSeller ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0F5434]">
                Pronto, {createdSeller.name}! Seu link de divulgação já está ativo:
              </p>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#DCE3DC] bg-white p-2">
                <code className="flex-1 break-all font-mono text-[11px] text-[#0F231B]">
                  {referralPath}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="shrink-0 rounded-md bg-[#146C43] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0F5434]"
                >
                  {copied ? "Copiado!" : "Copiar link"}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-2.5">
              {error ? (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Nome e sobrenome (ex.: João Silva)"
                  className="min-w-[200px] flex-1 rounded-lg border border-[#DCE3DC] bg-white px-3 py-2 text-xs text-[#0F231B] outline-none focus:border-[#146C43]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#146C43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F5434] disabled:opacity-50"
                >
                  {busy ? "Gerando..." : "Gerar link"}
                </button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
