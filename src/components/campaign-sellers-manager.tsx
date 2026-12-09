"use client";

import { useState } from "react";
import {
  formatCurrencyBrl,
  slugifyText,
  type CampaignSellerItem,
} from "@/core/client";

interface CampaignSellersManagerProps {
  campaignId: string;
  campaignSlug: string;
  initialSellers: CampaignSellerItem[];
}

export function CampaignSellersManager({
  campaignId,
  campaignSlug,
  initialSellers,
}: CampaignSellersManagerProps) {
  const [sellers, setSellers] = useState<CampaignSellerItem[]>(initialSellers);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!codeTouched) {
      setCode(slugifyText(nextName, 60));
    }
  }

  function handleCopyLink(seller: CampaignSellerItem) {
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "";
    const url = `${origin}/campanhas/${campaignSlug}?ref=${encodeURIComponent(seller.code)}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedId(seller.id);
        setTimeout(() => setCopiedId(null), 2000);
      });
    }
  }

  async function handleCreateSeller(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organizador/campanhas/${campaignId}/vendedores`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, code }),
      });
      const payload = (await response.json().catch(() => null)) as {
        seller?: CampaignSellerItem;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.seller) {
        setError(payload?.error?.message ?? "Não foi possível cadastrar o vendedor.");
        return;
      }

      setSellers((prev) => [...prev, payload.seller!]);
      setName("");
      setCode("");
      setCodeTouched(false);
    } catch {
      setError("Falha de conexão ao cadastrar vendedor.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSeller(sellerId: string) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organizador/campanhas/${campaignId}/vendedores`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(payload?.error?.message ?? "Não foi possível remover o vendedor.");
        return;
      }
      setSellers((prev) => prev.filter((s) => s.id !== sellerId));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
      <h2 className="text-lg font-bold text-[#122620]">
        Vendedores &amp; Links de Indicação (?ref=)
      </h2>
      <p className="mt-1 text-sm text-[#4B5D56]">
        Cadastre os jovens ou colaboradores da campanha para gerar links individuais e
        acompanhar o ranking de vendas pagas.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleCreateSeller} className="mt-4 flex flex-wrap gap-2">
        <input
          type="text"
          required
          minLength={2}
          value={name}
          onChange={(event) => handleNameChange(event.target.value)}
          placeholder="Nome do vendedor (ex.: João Silva)"
          className="min-w-[200px] flex-1 rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2 text-sm text-[#122620]"
        />
        <input
          type="text"
          required
          minLength={2}
          value={code}
          onChange={(event) => {
            setCodeTouched(true);
            setCode(event.target.value.toLowerCase());
          }}
          placeholder="Código (ex.: joao-silva)"
          className="w-44 rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2 text-sm font-mono text-[#122620]"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#146C43] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F5434] disabled:opacity-50"
        >
          + Adicionar vendedor
        </button>
      </form>

      {sellers.length === 0 ? (
        <p className="mt-4 text-xs text-[#4B5D56]">
          Nenhum vendedor cadastrado nesta campanha ainda.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-[#E2E8E2]">
          {sellers.map((seller, index) => (
            <li
              key={seller.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#122620]">
                  <span className="mr-1.5 text-xs font-bold text-[#146C43]">
                    #{index + 1}
                  </span>
                  {seller.name}
                  <code className="ml-2 rounded bg-[#EEF2ED] px-1.5 py-0.5 text-xs font-normal text-[#4C6057]">
                    ?ref={seller.code}
                  </code>
                </p>
                <p className="mt-0.5 text-xs text-[#4B5D56]">
                  <strong>{seller.paidNumbersCount}</strong>{" "}
                  {seller.paidNumbersCount === 1 ? "número pago" : "números pagos"} •{" "}
                  {seller.paidOrdersCount}{" "}
                  {seller.paidOrdersCount === 1 ? "pedido" : "pedidos"} •{" "}
                  <strong>{formatCurrencyBrl(seller.paidRevenueCents)}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyLink(seller)}
                  className="rounded-lg border border-[#146C43]/30 bg-[#E6F4EC] px-3 py-1.5 text-xs font-semibold text-[#0F5434] hover:bg-[#D5EDD9]"
                >
                  {copiedId === seller.id ? "Link copiado!" : "Copiar link"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteSeller(seller.id)}
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  Remover
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
