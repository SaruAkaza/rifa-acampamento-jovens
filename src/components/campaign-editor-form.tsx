"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  slugifyText,
  type AutomaticPixProvider,
  type CampaignImageInput,
  type CampaignStatus,
  type OrganizerCampaignDetail,
  type PixMode,
  type PublicOrganizationSummary,
} from "@/core/client";
import { PaymentSetupGuide } from "@/components/payment-setup-guide";
import { parseMediaEmbed } from "@/lib/media-embed";

interface CampaignEditorFormProps {
  mode: "create" | "edit";
  initialCampaign?: OrganizerCampaignDetail;
  availableOrganizations?: PublicOrganizationSummary[];
}

function formatCentsAsInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

function parseReaisToCents(raw: string): number {
  const compact = raw.trim().replace(/\s+/g, "");
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }
  return Math.round(parsed * 100);
}

function formatBasisPointsAsInput(basisPoints: number): string {
  if (!basisPoints) {
    return "0";
  }
  return (basisPoints / 100).toFixed(2).replace(".", ",");
}

function parsePercentToBasisPoints(raw: string): number {
  const normalized = raw.trim().replace(/\s+/g, "").replace(",", ".");
  if (!normalized) {
    return 0;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return Number.NaN;
  }
  return Math.round(parsed * 100);
}

export function CampaignEditorForm({
  mode,
  initialCampaign,
  availableOrganizations = [],
}: CampaignEditorFormProps) {
  const router = useRouter();

  const [organizationId, setOrganizationId] = useState(
    initialCampaign?.organizationId ?? availableOrganizations[0]?.id ?? "",
  );
  const [title, setTitle] = useState(initialCampaign?.title ?? "");
  const [slug, setSlug] = useState(initialCampaign?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [subtitle, setSubtitle] = useState(initialCampaign?.subtitle ?? "");
  const [description, setDescription] = useState(initialCampaign?.description ?? "");
  const [prizeDescription, setPrizeDescription] = useState(
    initialCampaign?.prizeDescription ?? "",
  );
  const [drawRule, setDrawRule] = useState(initialCampaign?.drawRule ?? "");
  const [status, setStatus] = useState<CampaignStatus>(
    initialCampaign?.status ?? "DRAFT",
  );

  const [totalNumbers, setTotalNumbers] = useState(
    String(initialCampaign?.totalNumbers ?? 200),
  );
  const [unitPriceReais, setUnitPriceReais] = useState(
    formatCentsAsInput(initialCampaign?.unitPriceCents ?? 2000),
  );
  const [maxNumbersPerOrder, setMaxNumbersPerOrder] = useState(
    String(initialCampaign?.maxNumbersPerOrder ?? 50),
  );
  const [reservationExpirationMinutes, setReservationExpirationMinutes] = useState(
    String(initialCampaign?.reservationExpirationMinutes ?? 30),
  );

  const [pixMode, setPixMode] = useState<PixMode>(
    initialCampaign?.pixMode ?? "STATIC",
  );
  const [acceptsCash, setAcceptsCash] = useState<boolean>(
    initialCampaign?.acceptsCash ?? true,
  );
  const [acceptsCard, setAcceptsCard] = useState<boolean>(
    initialCampaign?.acceptsCard ?? false,
  );
  const [cardMaxInstallments, setCardMaxInstallments] = useState(
    String(initialCampaign?.cardMaxInstallments ?? 12),
  );
  const [cardFeePercent, setCardFeePercent] = useState(
    formatBasisPointsAsInput(initialCampaign?.cardFeeBasisPoints ?? 0),
  );
  const [goalReais, setGoalReais] = useState(
    initialCampaign?.goalCents ? formatCentsAsInput(initialCampaign.goalCents) : "",
  );
  const [showSellerRanking, setShowSellerRanking] = useState<boolean>(
    initialCampaign?.showSellerRanking ?? false,
  );
  const [allowSellerSelfRegistration, setAllowSellerSelfRegistration] =
    useState<boolean>(initialCampaign?.allowSellerSelfRegistration ?? true);
  const [combos, setCombos] = useState<Array<{ quantity: string; priceReais: string }>>(
    initialCampaign?.combos.map((combo) => ({
      quantity: String(combo.quantity),
      priceReais: formatCentsAsInput(combo.totalPriceCents),
    })) ?? [],
  );
  const [pixKey, setPixKey] = useState(initialCampaign?.pixKey ?? "");
  const [pixReceiverName, setPixReceiverName] = useState(
    initialCampaign?.pixReceiverName ?? "",
  );
  const [pixReceiverCity, setPixReceiverCity] = useState(
    initialCampaign?.pixReceiverCity ?? "",
  );
  const [automaticPixProvider, setAutomaticPixProvider] =
    useState<AutomaticPixProvider>(
      initialCampaign?.automaticPixProvider ?? "MERCADO_PAGO",
    );
  const [automaticPixAccessToken, setAutomaticPixAccessToken] = useState("");
  const [automaticPixWebhookSecret, setAutomaticPixWebhookSecret] = useState("");
  const [clearAutomaticPixWebhookSecret, setClearAutomaticPixWebhookSecret] =
    useState(false);

  const [coverImageUrl, setCoverImageUrl] = useState(
    initialCampaign?.coverImageUrl ?? "",
  );
  const [uploadingCover, setUploadingCover] = useState(false);

  const [images, setImages] = useState<CampaignImageInput[]>(
    initialCampaign?.images.map((img) => ({ url: img.url, alt: img.alt })) ?? [],
  );
  const [externalImageUrl, setExternalImageUrl] = useState("");
  const [externalImageAlt, setExternalImageAlt] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingCampaign, setDeletingCampaign] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    if (mode === "create" && !slugTouched) {
      setSlug(slugifyText(nextTitle));
    }
  }

  async function handleCoverUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setErrorMessage(null);
    setUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/organizador/uploads", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        url?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.url) {
        setErrorMessage(
          payload?.error?.message ?? "Não foi possível enviar a foto de capa.",
        );
        return;
      }

      setCoverImageUrl(payload.url);
    } catch {
      setErrorMessage("Falha de conexão ao enviar a foto de capa.");
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleLocalUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setErrorMessage(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/organizador/uploads", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as {
        url?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.url) {
        setErrorMessage(
          payload?.error?.message ?? "Não foi possível enviar a imagem selecionada.",
        );
        return;
      }

      const uploadedUrl = payload.url;
      setImages((prev) => [
        ...prev,
        {
          url: uploadedUrl,
          alt: title.trim() || file.name.replace(/\.[^.]+$/, ""),
        },
      ]);
    } catch {
      setErrorMessage("Falha de conexão ao enviar a imagem.");
    } finally {
      setUploadingImage(false);
    }
  }

  function handleAddExternalImage() {
    const trimmedUrl = externalImageUrl.trim();
    if (!trimmedUrl) {
      return;
    }
    setErrorMessage(null);
    setImages((prev) => [
      ...prev,
      {
        url: trimmedUrl,
        alt: externalImageAlt.trim() || title.trim() || "Imagem da Campanha",
      },
    ]);
    setExternalImageUrl("");
    setExternalImageAlt("");
  }

  function moveImage(index: number, direction: -1 | 1) {
    setImages((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) {
        return prev;
      }
      const next = [...prev];
      const current = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = current;
      return next;
    });
  }

  function removeImage(index: number) {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  }

  function updateImageAlt(index: number, nextAlt: string) {
    setImages((prev) =>
      prev.map((img, idx) => (idx === index ? { ...img, alt: nextAlt } : img)),
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    const endpoint =
      mode === "create"
        ? "/api/organizador/campanhas"
        : `/api/organizador/campanhas/${initialCampaign?.id}`;
    const method = mode === "create" ? "POST" : "PATCH";

    const trimmedGoal = goalReais.trim();
    const parsedGoalCents = trimmedGoal ? parseReaisToCents(trimmedGoal) : null;
    const usesMercadoPago = pixMode === "AUTOMATIC" || acceptsCard;

    try {
      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: organizationId || null,
          title,
          slug,
          subtitle,
          description,
          prizeDescription,
          drawRule,
          status,
          totalNumbers: Number.parseInt(totalNumbers, 10),
          unitPriceCents: parseReaisToCents(unitPriceReais),
          maxNumbersPerOrder: Number.parseInt(maxNumbersPerOrder, 10),
          reservationExpirationMinutes: Number.parseInt(
            reservationExpirationMinutes,
            10,
          ),
          pixMode,
          acceptsCash,
          acceptsCard,
          cardMaxInstallments: Number.parseInt(cardMaxInstallments, 10),
          cardFeeBasisPoints: parsePercentToBasisPoints(cardFeePercent),
          goalCents: parsedGoalCents,
          showSellerRanking,
          allowSellerSelfRegistration,
          combos: combos
            .filter((c) => c.quantity.trim() !== "" || c.priceReais.trim() !== "")
            .map((c) => ({
              quantity: Number.parseInt(c.quantity, 10),
              totalPriceCents: parseReaisToCents(c.priceReais),
            })),
          coverImageUrl: coverImageUrl.trim() || null,
          pixKey: pixKey.trim() || null,
          pixReceiverName: pixReceiverName.trim() || null,
          pixReceiverCity: pixReceiverCity.trim() || null,
          automaticPixProvider: usesMercadoPago ? automaticPixProvider : null,
          automaticPixAccessToken: automaticPixAccessToken.trim() || null,
          automaticPixWebhookSecret: automaticPixWebhookSecret.trim() || null,
          clearAutomaticPixWebhookSecret,
          images,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message ?? "Não foi possível salvar a Campanha.",
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      router.push("/organizador");
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao salvar a Campanha.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteCampaign() {
    if (mode !== "edit" || !initialCampaign) {
      return;
    }

    setDeleteError(null);
    setDeletingCampaign(true);
    try {
      const response = await fetch(`/api/organizador/campanhas/${initialCampaign.id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setDeleteError(
          payload?.error?.message ?? "Não foi possível excluir a Campanha agora.",
        );
        return;
      }

      router.push("/organizador");
      router.refresh();
    } catch {
      setDeleteError("Falha de conexão ao excluir a Campanha.");
    } finally {
      setDeletingCampaign(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-8">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#122620]">Informações da Campanha</h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Defina identificação, textos de apresentação, prêmio e regra do sorteio.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {availableOrganizations.length > 0 ? (
            <div className="sm:col-span-2">
              <label
                htmlFor="campaign-organization"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Organização (Guarda-chuva)
              </label>
              <select
                id="campaign-organization"
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
              >
                {availableOrganizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} (/org/{org.slug})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="campaign-title"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Título da Campanha
            </label>
            <input
              id="campaign-title"
              type="text"
              required
              value={title}
              onChange={(event) => handleTitleChange(event.target.value)}
              placeholder="Ex.: Acampamento de Jovens 2026"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="campaign-slug"
                className="block text-sm font-medium text-[#122620]"
              >
                Slug da URL
              </label>
              <button
                type="button"
                onClick={() => {
                  setSlug(slugifyText(title));
                  setSlugTouched(true);
                }}
                className="text-xs font-semibold text-[#166534] hover:underline"
              >
                Gerar pelo título
              </button>
            </div>
            <input
              id="campaign-slug"
              type="text"
              required
              value={slug}
              onChange={(event) => {
                setSlug(event.target.value);
                setSlugTouched(true);
              }}
              placeholder="acampamento-de-jovens-2026"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="campaign-subtitle"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Subtítulo / Causa
            </label>
            <input
              id="campaign-subtitle"
              type="text"
              required
              value={subtitle}
              onChange={(event) => setSubtitle(event.target.value)}
              placeholder="Ex.: Arrecadação para inscrições e transporte do Acampamento"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="campaign-description"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Descrição completa
            </label>
            <textarea
              id="campaign-description"
              required
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-prize"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Prêmio
            </label>
            <textarea
              id="campaign-prize"
              required
              rows={3}
              value={prizeDescription}
              onChange={(event) => setPrizeDescription(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-draw-rule"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Regra do sorteio
            </label>
            <textarea
              id="campaign-draw-rule"
              required
              rows={3}
              value={drawRule}
              onChange={(event) => setDrawRule(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-status"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Status da Campanha
            </label>
            <select
              id="campaign-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as CampaignStatus)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            >
              <option value="DRAFT">Rascunho (oculta na vitrine)</option>
              <option value="ACTIVE">Ativa (aberta para Participantes)</option>
              <option value="CLOSED">Encerrada (somente consulta)</option>
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#122620]">
          Números, Valores e Reserva
        </h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Configure a grade de Números, preço unitário, limite por Pedido e expiração.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="campaign-total-numbers"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Quantidade de Números
            </label>
            <input
              id="campaign-total-numbers"
              type="number"
              min={1}
              max={10000}
              required
              value={totalNumbers}
              onChange={(event) => setTotalNumbers(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-unit-price"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Valor por Número (R$)
            </label>
            <input
              id="campaign-unit-price"
              type="text"
              required
              value={unitPriceReais}
              onChange={(event) => setUnitPriceReais(event.target.value)}
              placeholder="20,00"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-max-order"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Máximo por Pedido
            </label>
            <input
              id="campaign-max-order"
              type="number"
              min={1}
              required
              value={maxNumbersPerOrder}
              onChange={(event) => setMaxNumbersPerOrder(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="campaign-expiration"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Expiração da Reserva (min)
            </label>
            <input
              id="campaign-expiration"
              type="number"
              min={1}
              max={10080}
              required
              value={reservationExpirationMinutes}
              onChange={(event) => setReservationExpirationMinutes(event.target.value)}
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="campaign-goal"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Meta financeira da Campanha (R$, opcional)
            </label>
            <input
              id="campaign-goal"
              type="text"
              value={goalReais}
              onChange={(event) => setGoalReais(event.target.value)}
              placeholder="Ex.: 5000,00 (deixe em branco se não houver meta)"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div className="sm:col-span-2 space-y-2.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#122620]">
              <input
                type="checkbox"
                checked={showSellerRanking}
                onChange={(event) => setShowSellerRanking(event.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#166534]"
              />
              <span>
                Exibir ranking público de vendedores na página da campanha
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#122620]">
              <input
                type="checkbox"
                checked={allowSellerSelfRegistration}
                onChange={(event) =>
                  setAllowSellerSelfRegistration(event.target.checked)
                }
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#166534]"
              />
              <span>
                Permitir auto-cadastro de vendedores na página pública (nome e sobrenome)
              </span>
            </label>
          </div>

          <div className="sm:col-span-2 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#122620]">
                  Combos e descontos progressivos (opcional)
                </h3>
                <p className="text-xs text-[#4B5D56]">
                  Ex.: 5 números por R$ 80,00. O sistema aplica automaticamente o melhor
                  preço no carrinho.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCombos((prev) => [...prev, { quantity: "5", priceReais: "" }])
                }
                className="rounded-lg border border-[#146C43]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#146C43] hover:bg-[#E6F4EC]"
              >
                + Adicionar combo
              </button>
            </div>

            {combos.length > 0 ? (
              <div className="mt-3 space-y-2">
                {combos.map((combo, index) => (
                  <div key={index} className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={2}
                      value={combo.quantity}
                      onChange={(event) =>
                        setCombos((prev) =>
                          prev.map((item, idx) =>
                            idx === index
                              ? { ...item, quantity: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="Qtd (ex.: 5)"
                      className="w-28 rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                    />
                    <span className="text-xs text-[#4B5D56]">números por R$</span>
                    <input
                      type="text"
                      value={combo.priceReais}
                      onChange={(event) =>
                        setCombos((prev) =>
                          prev.map((item, idx) =>
                            idx === index
                              ? { ...item, priceReais: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder="80,00"
                      className="w-32 rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCombos((prev) => prev.filter((_, idx) => idx !== index))
                      }
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#122620]">Imagens da Campanha</h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Envie imagens locais do computador ou adicione URLs externas sem custo.
        </p>

        {/* Foto de capa dedicada (Vitrine e prévia do WhatsApp) */}
        <div className="mt-5 rounded-xl border border-[#146C43]/25 bg-[#E6F4EC]/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="block text-sm font-semibold text-[#0F231B]">
                Foto de capa (Vitrine e prévia do WhatsApp)
              </span>
              <p className="mt-0.5 text-xs text-[#4C6057]">
                Imagem exibida no card da página inicial e quando o link é compartilhado no
                WhatsApp. Se ficar vazia, usa automaticamente a primeira foto da galeria.
              </p>
            </div>
            {coverImageUrl ? (
              <button
                type="button"
                onClick={() => setCoverImageUrl("")}
                className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Remover capa
              </button>
            ) : null}
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            {coverImageUrl ? (
              <img
                src={coverImageUrl}
                alt="Prévia da foto de capa"
                className="h-20 w-32 shrink-0 rounded-lg border border-[#DCE3DC] bg-white object-cover"
              />
            ) : null}
            <div className="flex-1 space-y-2">
              <input
                id="campaign-cover-upload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingCover}
                onChange={handleCoverUpload}
                className="block w-full text-xs text-[#4C6057] file:mr-3 file:rounded-lg file:border-0 file:bg-[#146C43] file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0F5434]"
              />
              {uploadingCover ? (
                <p className="text-xs font-medium text-[#146C43]">
                  Enviando foto de capa...
                </p>
              ) : null}
              <input
                type="url"
                value={coverImageUrl}
                onChange={(event) => setCoverImageUrl(event.target.value)}
                placeholder="Ou cole a URL da foto de capa (https://...)"
                className="w-full rounded-lg border border-[#DCE3DC] bg-white px-3 py-2 text-xs text-[#0F231B] outline-none focus:border-[#146C43]"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8F9F6] p-4">
            <label
              htmlFor="campaign-local-upload"
              className="block text-sm font-semibold text-[#122620]"
            >
              Upload local (PNG, JPG, WebP ou GIF até 10 MB)
            </label>
            <input
              id="campaign-local-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={uploadingImage}
              onChange={handleLocalUpload}
              className="mt-2 block w-full text-xs text-[#4B5D56] file:mr-3 file:rounded-lg file:border-0 file:bg-[#166534] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#14532D]"
            />
            {uploadingImage ? (
              <p className="mt-2 text-xs font-medium text-[#166534]">
                Enviando imagem...
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4 space-y-2.5">
            <span className="block text-sm font-semibold text-[#122620]">
              Adicionar por URL externa (foto ou vídeo Instagram / YouTube)
            </span>
            <input
              type="url"
              value={externalImageUrl}
              onChange={(event) => setExternalImageUrl(event.target.value)}
              placeholder="https://www.instagram.com/reel/... ou URL de imagem"
              className="w-full rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620] outline-none focus:border-[#166534]"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={externalImageAlt}
                onChange={(event) => setExternalImageAlt(event.target.value)}
                placeholder="Descrição da foto ou vídeo"
                className="flex-1 rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620] outline-none focus:border-[#166534]"
              />
              <button
                type="button"
                onClick={handleAddExternalImage}
                className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs font-semibold text-[#122620] hover:bg-[#F1F5F9]"
              >
                Adicionar URL
              </button>
            </div>
          </div>
        </div>

        {images.length > 0 ? (
          <ul className="mt-5 space-y-3">
            {images.map((image, index) => {
              const videoEmbed = parseMediaEmbed(image.url);
              return (
              <li
                key={`${image.url}-${index}`}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-3"
              >
                {videoEmbed ? (
                  <div className="flex h-16 w-24 shrink-0 flex-col items-center justify-center rounded-lg border border-[#146C43]/30 bg-[#E6F4EC] text-[#0F5434]">
                    <span className="text-sm leading-none" aria-hidden="true">
                      ▶
                    </span>
                    <span className="mt-0.5 text-[10px] font-semibold">
                      {videoEmbed.kind === "instagram" ? "Instagram" : "YouTube"}
                    </span>
                  </div>
                ) : (
                  <img
                    src={image.url}
                    alt={image.alt}
                    className="h-16 w-24 shrink-0 rounded-lg border border-[#E2E8E2] bg-white object-cover"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate text-xs font-medium text-[#4B5D56]">
                    {image.url}
                  </p>
                  <input
                    type="text"
                    value={image.alt}
                    onChange={(event) => updateImageAlt(index, event.target.value)}
                    aria-label={`Descrição da imagem ${index + 1}`}
                    placeholder="Texto alternativo da imagem"
                    className="w-full rounded-lg border border-[#E2E8E2] bg-white px-2.5 py-1.5 text-xs text-[#122620]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveImage(index, -1)}
                    className="rounded-lg border border-[#E2E8E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#122620] disabled:opacity-40"
                  >
                    Subir
                  </button>
                  <button
                    type="button"
                    disabled={index === images.length - 1}
                    onClick={() => moveImage(index, 1)}
                    className="rounded-lg border border-[#E2E8E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#122620] disabled:opacity-40"
                  >
                    Descer
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(index)}
                    className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Remover
                  </button>
                </div>
              </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-[#4B5D56]">
            Nenhuma imagem adicionada ainda.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#122620]">
          Meios de Pagamento (Pix, Cartão e Dinheiro)
        </h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Escolha entre Pix Estático (taxa zero e conferência manual) ou Pix Automático
          com baixa instantânea. Você também pode habilitar pagamento com Cartão via
          Mercado Pago Checkout Pro e pagamento presencial em Dinheiro.
        </p>

        <div className="mt-5 space-y-5">
          <PaymentSetupGuide campaignSlug={slug} />

          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                pixMode === "STATIC"
                  ? "border-[#166534] bg-[#E8F5EC]/40"
                  : "border-[#E2E8E2] bg-white"
              }`}
            >
              <input
                type="radio"
                name="pixMode"
                value="STATIC"
                checked={pixMode === "STATIC"}
                onChange={() => setPixMode("STATIC")}
                className="mt-1"
              />
              <div>
                <span className="block text-sm font-semibold text-[#122620]">
                  Pix Estático (taxa zero)
                </span>
                <span className="block text-xs text-[#4B5D56]">
                  QR Code com chave Pix da igreja e confirmação manual no painel.
                </span>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                pixMode === "AUTOMATIC"
                  ? "border-[#166534] bg-[#E8F5EC]/40"
                  : "border-[#E2E8E2] bg-white"
              }`}
            >
              <input
                type="radio"
                name="pixMode"
                value="AUTOMATIC"
                checked={pixMode === "AUTOMATIC"}
                onChange={() => setPixMode("AUTOMATIC")}
                className="mt-1"
              />
              <div>
                <span className="block text-sm font-semibold text-[#122620]">
                  Pix Automático (baixa instantânea)
                </span>
                <span className="block text-xs text-[#4B5D56]">
                  Cobrança dinâmica com confirmação automática por webhook.
                </span>
              </div>
            </label>
          </div>

          {pixMode === "STATIC" ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="campaign-pix-key"
                  className="mb-1.5 block text-sm font-medium text-[#122620]"
                >
                  Chave Pix
                </label>
                <input
                  id="campaign-pix-key"
                  type="text"
                  value={pixKey}
                  onChange={(event) => setPixKey(event.target.value)}
                  placeholder="acampamento@igreja.local"
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                />
              </div>

              <div>
                <label
                  htmlFor="campaign-pix-receiver"
                  className="mb-1.5 block text-sm font-medium text-[#122620]"
                >
                  Nome do recebedor
                </label>
                <input
                  id="campaign-pix-receiver"
                  type="text"
                  value={pixReceiverName}
                  onChange={(event) => setPixReceiverName(event.target.value)}
                  placeholder="Igreja Comunidade Jovem"
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                />
              </div>

              <div>
                <label
                  htmlFor="campaign-pix-city"
                  className="mb-1.5 block text-sm font-medium text-[#122620]"
                >
                  Cidade do recebedor
                </label>
                <input
                  id="campaign-pix-city"
                  type="text"
                  value={pixReceiverCity}
                  onChange={(event) => setPixReceiverCity(event.target.value)}
                  placeholder="SAO PAULO"
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                />
              </div>
            </div>
          ) : null}

          <div className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4 space-y-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#122620]">
              <input
                type="checkbox"
                checked={acceptsCard}
                onChange={(event) => setAcceptsCard(event.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#166534]"
              />
              <span>
                Aceitar pagamento com Cartão (Mercado Pago Checkout Pro)
              </span>
            </label>

            {acceptsCard ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="campaign-card-installments"
                    className="mb-1.5 block text-sm font-medium text-[#122620]"
                  >
                    Máximo de parcelas (1x a 12x)
                  </label>
                  <select
                    id="campaign-card-installments"
                    value={cardMaxInstallments}
                    onChange={(event) => setCardMaxInstallments(event.target.value)}
                    className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={String(n)}>
                        Até {n}x
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="campaign-card-fee"
                    className="mb-1.5 block text-sm font-medium text-[#122620]"
                  >
                    Repasse de taxa do cartão (%, padrão 0)
                  </label>
                  <input
                    id="campaign-card-fee"
                    type="text"
                    value={cardFeePercent}
                    onChange={(event) => setCardFeePercent(event.target.value)}
                    placeholder="0 ou 4,99"
                    className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                  />
                  <p className="mt-1 text-xs text-[#4B5D56]">
                    Deixe 0 para a igreja absorver a taxa sem acréscimo ao Participante.
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {pixMode === "AUTOMATIC" || acceptsCard ? (
            <div className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#122620]">
                  Credenciais do Mercado Pago
                </h3>
                <p className="text-xs text-[#4B5D56]">
                  {pixMode === "AUTOMATIC" && acceptsCard
                    ? "Usadas tanto para o Pix Automático quanto para o Checkout Pro de Cartão."
                    : acceptsCard
                      ? "Obrigatórias ao publicar Campanha com Cartão ativo, mesmo usando Pix Estático."
                      : "Usadas para cobrança dinâmica de Pix Automático e webhook."}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="campaign-automatic-pix-provider"
                    className="mb-1.5 block text-sm font-medium text-[#122620]"
                  >
                    Provedor
                  </label>
                  <select
                    id="campaign-automatic-pix-provider"
                    value={automaticPixProvider}
                    onChange={(event) =>
                      setAutomaticPixProvider(event.target.value as AutomaticPixProvider)
                    }
                    className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                  >
                    <option value="MERCADO_PAGO">Mercado Pago</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="campaign-automatic-pix-token"
                    className="mb-1.5 block text-sm font-medium text-[#122620]"
                  >
                    Access Token do Mercado Pago
                  </label>
                  <input
                    id="campaign-automatic-pix-token"
                    type="password"
                    autoComplete="new-password"
                    value={automaticPixAccessToken}
                    onChange={(event) => setAutomaticPixAccessToken(event.target.value)}
                    placeholder={
                      initialCampaign?.hasAutomaticPixAccessToken
                        ? "Configurado (deixe em branco para manter)"
                        : "Cole o Access Token"
                    }
                    className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                  />
                  {initialCampaign?.hasAutomaticPixAccessToken ? (
                    <p className="mt-1 text-xs text-[#166534]">
                      Token já configurado; deixe em branco para manter o atual.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="campaign-automatic-pix-webhook-secret"
                    className="mb-1.5 block text-sm font-medium text-[#122620]"
                  >
                    Segredo do webhook (opcional)
                  </label>
                  <input
                    id="campaign-automatic-pix-webhook-secret"
                    type="password"
                    autoComplete="new-password"
                    disabled={clearAutomaticPixWebhookSecret}
                    value={automaticPixWebhookSecret}
                    onChange={(event) =>
                      setAutomaticPixWebhookSecret(event.target.value)
                    }
                    placeholder={
                      initialCampaign?.hasAutomaticPixWebhookSecret
                        ? "Configurado (deixe em branco para manter)"
                        : "Opcional"
                    }
                    className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] disabled:bg-[#F1F5F9]"
                  />
                  {initialCampaign?.hasAutomaticPixWebhookSecret ? (
                    <label className="mt-1.5 flex items-center gap-2 text-xs text-[#4B5D56]">
                      <input
                        type="checkbox"
                        checked={clearAutomaticPixWebhookSecret}
                        onChange={(event) => {
                          setClearAutomaticPixWebhookSecret(event.target.checked);
                          if (event.target.checked) {
                            setAutomaticPixWebhookSecret("");
                          }
                        }}
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#166534]"
                      />
                      <span>Remover segredo do webhook salvo</span>
                    </label>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <label className="flex items-center gap-2.5 pt-1 text-sm font-medium text-[#122620]">
            <input
              type="checkbox"
              checked={acceptsCash}
              onChange={(event) => setAcceptsCash(event.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#166534]"
            />
            <span>Aceitar pagamento em Dinheiro (presencial com o Organizador)</span>
          </label>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/organizador"
          className="rounded-xl border border-[#E2E8E2] bg-white px-5 py-2.5 text-sm font-semibold text-[#4B5D56] hover:bg-[#F8F9F6]"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-60"
        >
          {submitting
            ? "Salvando..."
            : mode === "create"
              ? "Criar Campanha"
              : "Salvar alterações"}
        </button>
      </div>
    </form>

    {mode === "edit" && initialCampaign ? (
      <section className="mt-10 rounded-2xl border border-[#FECACA] bg-[#FEF2F2]/60 p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#991B1B]">Zona de Perigo</h2>
        <p className="mt-1 text-sm text-[#7F1D1D]">
          Excluir a Campanha remove permanentemente todas as imagens,{" "}
          <strong>Pedidos</strong>, <strong>Números</strong> reservados/pagos e registros
          financeiros vinculados a ela. Essa ação não pode ser desfeita.
        </p>

        {deleteError ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-medium text-[#991B1B]"
          >
            {deleteError}
          </div>
        ) : null}

        {!showDeleteConfirmation ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteConfirmText("");
                setShowDeleteConfirmation(true);
              }}
              className="rounded-xl border border-[#FECACA] bg-white px-4 py-2.5 text-sm font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
            >
              Excluir Campanha
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 rounded-xl border border-[#FECACA] bg-white p-4">
            <label
              htmlFor="confirm-delete-campaign"
              className="block text-sm font-medium text-[#122620]"
            >
              Para confirmar a exclusão de{" "}
              <strong className="text-[#991B1B]">{initialCampaign.title}</strong>, digite{" "}
              <code className="rounded bg-[#FEF2F2] px-1.5 py-0.5 font-mono text-xs font-bold text-[#991B1B]">
                EXCLUIR
              </code>{" "}
              abaixo:
            </label>
            <input
              id="confirm-delete-campaign"
              type="text"
              value={deleteConfirmText}
              onChange={(event) => setDeleteConfirmText(event.target.value)}
              placeholder="EXCLUIR"
              className="w-full max-w-xs rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2 text-sm text-[#122620] outline-none focus:border-[#991B1B]"
            />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={
                  deletingCampaign ||
                  deleteConfirmText.trim().toUpperCase() !== "EXCLUIR"
                }
                onClick={() => void handleDeleteCampaign()}
                className="rounded-xl bg-[#991B1B] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deletingCampaign
                  ? "Excluindo Campanha..."
                  : "Confirmar exclusão permanente"}
              </button>
              <button
                type="button"
                disabled={deletingCampaign}
                onClick={() => {
                  setShowDeleteConfirmation(false);
                  setDeleteConfirmText("");
                  setDeleteError(null);
                }}
                className="rounded-xl border border-[#E2E8E2] bg-white px-4 py-2 text-sm font-semibold text-[#4B5D56] hover:bg-[#F8F9F6]"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    ) : null}
    </>
  );
}
