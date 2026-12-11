"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  calculateComboPricing,
  formatCurrencyBrl,
  formatDateTimeBr,
  formatNumberLabel,
  type CampaignComboItem,
  type CampaignCounters,
  type CampaignStatus,
  type PublicCampaignNumber,
  type PublicCampaignWinner,
  type PublicOrderDetail,
  type QuickPickResult,
} from "@/core/client";
import { CampaignProgress } from "./campaign-progress";
import { OrderCheckoutDialog } from "./order-checkout-dialog";

type StatusFilter = "ALL" | "AVAILABLE" | "RESERVED" | "PAID";

interface CampaignNumberWorkspaceProps {
  campaignSlug: string;
  initialStatus: CampaignStatus;
  totalNumbers: number;
  unitPriceCents: number;
  maxNumbersPerOrder: number;
  reservationExpirationMinutes: number;
  initialAcceptsCash: boolean;
  initialAcceptsCard: boolean;
  initialCardFeeBasisPoints: number;
  initialCardMaxInstallments: number;
  initialCounters: CampaignCounters;
  initialNumbers: PublicCampaignNumber[];
  initialWinner: PublicCampaignWinner | null;
  combos?: CampaignComboItem[];
}

interface OccupiedInspector {
  label: string;
  status: "RESERVED" | "PAID";
  participantName: string | null;
}

function getStorageKey(slug: string): string {
  return `campanha:selecao:${slug}`;
}

export function CampaignNumberWorkspace({
  campaignSlug,
  initialStatus,
  totalNumbers,
  unitPriceCents,
  maxNumbersPerOrder,
  reservationExpirationMinutes,
  initialAcceptsCash,
  initialAcceptsCard,
  initialCardFeeBasisPoints,
  initialCardMaxInstallments,
  initialCounters,
  initialNumbers,
  initialWinner,
  combos = [],
}: CampaignNumberWorkspaceProps) {
  const router = useRouter();
  const [campaignStatus, setCampaignStatus] = useState<CampaignStatus>(initialStatus);
  const [acceptsCash, setAcceptsCash] = useState<boolean>(initialAcceptsCash);
  const [acceptsCard, setAcceptsCard] = useState<boolean>(initialAcceptsCard);
  const [cardFeeBasisPoints, setCardFeeBasisPoints] = useState<number>(
    initialCardFeeBasisPoints,
  );
  const [cardMaxInstallments, setCardMaxInstallments] = useState<number>(
    initialCardMaxInstallments,
  );
  const [counters, setCounters] = useState<CampaignCounters>(initialCounters);
  const [numbers, setNumbers] = useState<PublicCampaignNumber[]>(initialNumbers);
  const [winner, setWinner] = useState<PublicCampaignWinner | null>(initialWinner);
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [hasHydratedSelection, setHasHydratedSelection] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [customQuantity, setCustomQuantity] = useState("5");
  const [isPicking, setIsPicking] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<"info" | "error">("info");
  const [occupiedInfo, setOccupiedInfo] = useState<OccupiedInspector | null>(null);
  const [sellerCode, setSellerCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const storageKey = `campanha:ref:${campaignSlug}`;
    const params = new URLSearchParams(window.location.search);
    const refFromUrl = params.get("ref")?.trim();
    if (refFromUrl) {
      setSellerCode(refFromUrl);
      try {
        window.sessionStorage.setItem(storageKey, refFromUrl);
      } catch {
        // Ignore storage errors in private mode.
      }
      return;
    }
    try {
      const savedRef = window.sessionStorage.getItem(storageKey)?.trim();
      if (savedRef) {
        setSellerCode(savedRef);
      }
    } catch {
      // Ignore storage errors.
    }
  }, [campaignSlug]);

  const isActive = campaignStatus === "ACTIVE";

  const availableNumberSet = useMemo(() => {
    const set = new Set<number>();
    for (const item of numbers) {
      if (item.status === "AVAILABLE") {
        set.add(item.number);
      }
    }
    return set;
  }, [numbers]);

  const refreshLiveState = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/campanhas/${encodeURIComponent(campaignSlug)}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        return;
      }
      const data = (await response.json()) as {
        status: CampaignStatus;
        acceptsCash?: boolean;
        acceptsCard?: boolean;
        cardFeeBasisPoints?: number;
        cardMaxInstallments?: number;
        counters: CampaignCounters;
        numbers: PublicCampaignNumber[];
        winner?: PublicCampaignWinner | null;
      };
      setCampaignStatus(data.status);
      if (typeof data.acceptsCash === "boolean") {
        setAcceptsCash(data.acceptsCash);
      }
      if (typeof data.acceptsCard === "boolean") {
        setAcceptsCard(data.acceptsCard);
      }
      if (typeof data.cardFeeBasisPoints === "number") {
        setCardFeeBasisPoints(data.cardFeeBasisPoints);
      }
      if (typeof data.cardMaxInstallments === "number") {
        setCardMaxInstallments(data.cardMaxInstallments);
      }
      setCounters(data.counters);
      setNumbers(data.numbers);
      if (data.winner !== undefined) {
        setWinner(data.winner);
      }

      const nextAvailable = new Set<number>();
      for (const item of data.numbers) {
        if (item.status === "AVAILABLE") {
          nextAvailable.add(item.number);
        }
      }
      setSelectedNumbers((current) =>
        current.filter((value) => nextAvailable.has(value)),
      );
    } catch {
      // Ignore transient network errors during background counter refresh.
    }
  }, [campaignSlug]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void refreshLiveState();
    }, 15_000);

    function handleVisibilityOrFocus() {
      if (document.visibilityState === "visible") {
        void refreshLiveState();
      }
    }

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [refreshLiveState]);

  useEffect(() => {
    if (!isActive) {
      setSelectedNumbers([]);
      setHasHydratedSelection(true);
      return;
    }

    try {
      const raw = window.sessionStorage.getItem(getStorageKey(campaignSlug));
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          const validStored = Array.from(
            new Set(
              parsed.filter(
                (item): item is number =>
                  typeof item === "number" && availableNumberSet.has(item),
              ),
            ),
          )
            .slice(0, maxNumbersPerOrder)
            .sort((a, b) => a - b);
          setSelectedNumbers(validStored);
        }
      }
    } catch {
      // Ignore storage read errors in restricted browsers.
    } finally {
      setHasHydratedSelection(true);
    }
  }, [availableNumberSet, campaignSlug, isActive, maxNumbersPerOrder]);

  useEffect(() => {
    if (!hasHydratedSelection) {
      return;
    }
    try {
      window.sessionStorage.setItem(
        getStorageKey(campaignSlug),
        JSON.stringify(selectedNumbers),
      );
    } catch {
      // Ignore storage write errors in restricted browsers.
    }
  }, [campaignSlug, hasHydratedSelection, selectedNumbers]);

  const selectedSet = useMemo(() => new Set(selectedNumbers), [selectedNumbers]);

  const searchDigits = useMemo(() => searchQuery.replace(/\D/g, ""), [searchQuery]);

  const filteredNumbers = useMemo(() => {
    return numbers.filter((item) => {
      if (filter !== "ALL" && item.status !== filter) {
        return false;
      }
      if (
        searchDigits.length > 0 &&
        !item.label.includes(searchDigits) &&
        !String(item.number).includes(searchDigits)
      ) {
        return false;
      }
      return true;
    });
  }, [filter, numbers, searchDigits]);

  const selectedItems = useMemo(
    () =>
      selectedNumbers.map((value) => ({
        number: value,
        label: formatNumberLabel(value, totalNumbers),
      })),
    [selectedNumbers, totalNumbers],
  );

  const pricing = useMemo(
    () => calculateComboPricing(selectedNumbers.length, unitPriceCents, combos),
    [selectedNumbers.length, unitPriceCents, combos],
  );
  const totalCents = pricing.totalCents;

  function showError(message: string) {
    setFeedbackKind("error");
    setFeedbackMessage(message);
  }

  function showInfo(message: string) {
    setFeedbackKind("info");
    setFeedbackMessage(message);
  }

  function handleNumberClick(item: PublicCampaignNumber) {
    setOccupiedInfo(null);

    if (item.status !== "AVAILABLE") {
      setOccupiedInfo({
        label: item.label,
        status: item.status,
        participantName: item.participantName,
      });
      return;
    }

    if (!isActive) {
      showError("Esta Campanha está encerrada e não aceita novas seleções.");
      return;
    }

    if (selectedSet.has(item.number)) {
      setSelectedNumbers((current) =>
        current.filter((value) => value !== item.number),
      );
      setFeedbackMessage(null);
      return;
    }

    if (selectedNumbers.length >= maxNumbersPerOrder) {
      showError(
        `Limite máximo de ${maxNumbersPerOrder} Números por Pedido atingido.`,
      );
      return;
    }

    setSelectedNumbers((current) =>
      [...current, item.number].sort((a, b) => a - b),
    );
    setFeedbackMessage(null);
  }

  function handleClearSelection() {
    setSelectedNumbers([]);
    setOccupiedInfo(null);
    setFeedbackMessage(null);
  }

  function handleCheckoutSuccess(order: PublicOrderDetail) {
    setIsCheckoutOpen(false);
    setSelectedNumbers([]);
    try {
      window.sessionStorage.removeItem(getStorageKey(campaignSlug));
    } catch {
      // Ignore storage errors in restricted browsers.
    }
    router.push(`/pedidos/${encodeURIComponent(order.publicCode)}`);
  }

  function handleCheckoutConflict(unavailable: number[], conflictMessage: string) {
    const unavailableSet = new Set(unavailable);
    const remaining = selectedNumbers.filter((value) => !unavailableSet.has(value));
    setSelectedNumbers(remaining);
    void refreshLiveState();

    showError(conflictMessage);
    if (remaining.length === 0) {
      setIsCheckoutOpen(false);
    }
  }

  async function handleQuickPick(quantity: number) {
    if (!isActive) {
      showError("Esta Campanha está encerrada e não aceita novas seleções.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      showError("Informe uma quantidade válida maior que zero.");
      return;
    }

    if (selectedNumbers.length + quantity > maxNumbersPerOrder) {
      const remainingLimit = Math.max(
        0,
        maxNumbersPerOrder - selectedNumbers.length,
      );
      showError(
        remainingLimit === 0
          ? `Você já atingiu o limite máximo de ${maxNumbersPerOrder} Números por Pedido.`
          : `Você pode adicionar no máximo mais ${remainingLimit} Número(s) neste Pedido (limite de ${maxNumbersPerOrder}).`,
      );
      return;
    }

    setIsPicking(true);
    setOccupiedInfo(null);
    try {
      const response = await fetch(
        `/api/campanhas/${encodeURIComponent(campaignSlug)}/escolha-rapida`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quantity,
            alreadySelectedNumbers: selectedNumbers,
          }),
        },
      );

      const payload = (await response.json()) as
        | QuickPickResult
        | { error?: { code?: string; message?: string; unavailableNumbers?: number[] } };

      if (!response.ok || !("selectedNumbers" in payload)) {
        const errorInfo = "error" in payload ? payload.error : undefined;
        const unavailable = errorInfo?.unavailableNumbers;
        if (unavailable && unavailable.length > 0) {
          const unavailableSet = new Set(unavailable);
          const labels = unavailable
            .map((value) => formatNumberLabel(value, totalNumbers))
            .join(", ");
          setSelectedNumbers((current) =>
            current.filter((value) => !unavailableSet.has(value)),
          );
          void refreshLiveState();
          showError(
            `Os Números ${labels} acabaram de ficar indisponíveis e foram removidos da sua seleção. Tente novamente.`,
          );
          return;
        }

        const message =
          errorInfo?.message ?? "Não foi possível completar a Escolha rápida.";
        showError(message);
        return;
      }

      const nextNumbers = payload.selectedNumbers.map((item) => item.number);
      setSelectedNumbers(nextNumbers);
      const pickedLabels = payload.pickedNumbers
        .map((item) => item.label)
        .join(", ");
      showInfo(`Escolha rápida adicionou: ${pickedLabels}.`);
    } catch {
      showError("Erro de conexão ao executar a Escolha rápida.");
    } finally {
      setIsPicking(false);
    }
  }

  const filterOptions: Array<{
    key: StatusFilter;
    label: string;
    count: number;
  }> = [
    { key: "ALL", label: "Todos", count: counters.total },
    { key: "AVAILABLE", label: "Disponíveis", count: counters.available },
    { key: "RESERVED", label: "Reservados", count: counters.reserved },
    { key: "PAID", label: "Pagos", count: counters.paid },
  ];

  return (
    <div className={isActive ? "space-y-6 pb-40" : "space-y-6 pb-10"}>
      {/* Resultado do Sorteio / Ganhador */}
      {winner ? (
        <section
          aria-label="Resultado do sorteio"
          className="rounded-2xl border-2 border-[#D97706]/50 bg-[#FFFBEB] p-6 shadow-xs"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full border border-[#D97706]/30 bg-white px-3 py-1 text-xs font-semibold text-[#92400E]">
                {winner.drawMethod === "RANDOM"
                  ? "Sorteio aleatório auditável"
                  : "Resultado registrado"}
              </span>
              <h2 className="mt-2 text-xl font-bold text-[#0F231B] sm:text-2xl">
                {winner.participantName
                  ? `Parabéns, ${winner.participantName}!`
                  : `Número ${winner.label} apurado`}
              </h2>
              <p className="mt-1 text-sm text-[#78350F]">
                Apurado em {formatDateTimeBr(winner.drawnAt)} (horário de Brasília)
              </p>
              {!winner.numberWasPaid ? (
                <p className="mt-2 text-xs font-medium text-[#92400E]">
                  Observação: este número não constava como pago no momento do registro.
                </p>
              ) : null}
            </div>

            <div className="shrink-0 rounded-2xl border border-[#D97706]/35 bg-white px-6 py-4 text-center shadow-xs">
              <span className="block text-xs font-medium text-[#92400E]">
                Número sorteado
              </span>
              <span className="font-mono tabular-nums mt-1 block text-3xl font-extrabold text-[#146C43]">
                {winner.label}
              </span>
            </div>
          </div>
        </section>
      ) : null}

      {/* Contadores em tempo real da Campanha */}
      <section
        aria-label="Contadores de Números da Campanha"
        className="ticket-card p-5"
      >
        <CampaignProgress
          counters={counters}
          progressLabel="Contadores em tempo real"
        />
      </section>

      {!isActive ? (
        <section
          role="status"
          className="rounded-2xl border border-[#D97706]/40 bg-[#FEF3C7] p-5 text-sm font-medium text-[#92400E]"
        >
          Esta campanha está encerrada. A grade abaixo permanece disponível apenas para
          consulta.
        </section>
      ) : (
        /* Bloco de Escolha rápida */
        <section
          aria-label="Escolha rápida de Números"
          className="ticket-card p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#0F231B]">Escolha rápida</h2>
              <p className="mt-1 text-sm text-[#4C6057]">
                Selecione números disponíveis de forma aleatória (até{" "}
                <span className="font-mono tabular-nums font-semibold text-[#0F231B]">
                  {maxNumbersPerOrder}
                </span>{" "}
                por pedido).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {[1, 5, 10].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={isPicking}
                  onClick={() => void handleQuickPick(preset)}
                  className="min-h-10 rounded-xl border border-[#146C43]/25 bg-[#E6F4EC] px-3.5 py-2 text-sm font-semibold text-[#0F5434] transition-colors hover:bg-[#D4ECDE] disabled:opacity-50"
                >
                  +{preset} aleatório{preset > 1 ? "s" : ""}
                </button>
              ))}

              <form
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleQuickPick(Number.parseInt(customQuantity, 10));
                }}
              >
                <label htmlFor="quick-pick-quantity" className="sr-only">
                  Quantidade para Escolha rápida
                </label>
                <input
                  id="quick-pick-quantity"
                  type="number"
                  min={1}
                  max={maxNumbersPerOrder}
                  value={customQuantity}
                  onChange={(event) => setCustomQuantity(event.target.value)}
                  className="font-mono tabular-nums h-10 w-20 rounded-xl border border-[#B8C7BC] bg-white px-3 text-center text-sm font-semibold text-[#0F231B] focus:border-[#146C43] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isPicking}
                  className="min-h-10 rounded-xl bg-[#146C43] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434] disabled:opacity-50"
                >
                  {isPicking ? "Escolhendo..." : "Escolher aleatórios"}
                </button>
              </form>

              {selectedNumbers.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="min-h-10 rounded-xl border border-[#DCE3DC] bg-[#F4F6F3] px-3.5 py-2 text-sm font-medium text-[#4C6057] transition-colors hover:bg-[#E7EDE6] hover:text-[#0F231B]"
                >
                  Limpar seleção
                </button>
              ) : null}
            </div>
          </div>

          {feedbackMessage ? (
            <div
              role={feedbackKind === "error" ? "alert" : "status"}
              className={`mt-4 rounded-xl border px-4 py-2.5 text-sm font-medium ${
                feedbackKind === "error"
                  ? "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]"
                  : "border-[#BBF7D0] bg-[#E6F4EC] text-[#0F5434]"
              }`}
            >
              {feedbackMessage}
            </div>
          ) : null}
        </section>
      )}

      {/* Legenda e filtros */}
      <section
        aria-label="Filtros e legenda da grade de Números"
        className="ticket-card p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="tablist"
              aria-label="Filtrar Números por status"
              className="flex flex-wrap gap-2"
            >
              {filterOptions.map((option) => {
                const isSelected = filter === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setFilter(option.key)}
                    className={`min-h-10 rounded-xl border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                      isSelected
                        ? "border-[#0F231B] bg-[#0F231B] text-white"
                        : "border-[#DCE3DC] bg-[#F4F6F3] text-[#4C6057] hover:bg-[#E7EDE6] hover:text-[#0F231B]"
                    }`}
                  >
                    {option.label}{" "}
                    <span className="font-mono tabular-nums opacity-80">
                      ({option.count})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                inputMode="numeric"
                maxLength={6}
                aria-label="Buscar Número na grade"
                placeholder="Buscar número (ex.: 027)"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="min-h-10 w-48 rounded-xl border border-[#B8C7BC] bg-white px-3 py-1.5 text-sm text-[#0F231B] placeholder:text-[#4C6057]/70 focus:border-[#146C43] focus:outline-none focus:ring-2 focus:ring-[#146C43]/15"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="min-h-10 rounded-xl border border-[#DCE3DC] bg-[#F4F6F3] px-3 py-1.5 text-xs font-medium text-[#4C6057] hover:bg-[#E7EDE6] hover:text-[#0F231B]"
                >
                  Limpar
                </button>
              ) : null}
            </div>
          </div>

          <ul
            aria-label="Legenda dos estados dos Números"
            className="flex flex-wrap items-center gap-4 text-xs font-medium text-[#4C6057]"
          >
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded border border-[#B8C7BC] bg-white" />
              <span>Disponível</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded bg-[#146C43]" />
              <span>Selecionado</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded border border-[#D97706] bg-[#FEF3C7]" />
              <span>Reservado</span>
            </li>
            <li className="flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded border border-[#CBD5E1] bg-[#EEF2F6]" />
              <span>Pago</span>
            </li>
          </ul>
        </div>

        {occupiedInfo ? (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#DCE3DC] bg-[#F4F6F3] px-4 py-2.5 text-sm text-[#0F231B]"
          >
            <span>
              Número{" "}
              <strong className="font-mono tabular-nums">{occupiedInfo.label}</strong>{" "}
              está{" "}
              <strong>
                {occupiedInfo.status === "PAID" ? "Pago" : "Reservado"}
              </strong>
              {occupiedInfo.participantName
                ? ` por ${occupiedInfo.participantName}.`
                : "."}
            </span>
            <button
              type="button"
              onClick={() => setOccupiedInfo(null)}
              className="text-xs font-medium text-[#4C6057] hover:text-[#0F231B]"
            >
              Fechar
            </button>
          </div>
        ) : null}

        {/* Grade de Números */}
        {filteredNumbers.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#B8C7BC] bg-[#F4F6F3] p-8 text-center text-sm text-[#4C6057]">
            <p>
              {searchDigits
                ? `Nenhum número correspondente a "${searchDigits}" com esse filtro.`
                : "Nenhum número encontrado com o filtro selecionado."}
            </p>
            {searchQuery || filter !== "ALL" ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setFilter("ALL");
                }}
                className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-[#DCE3DC] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F231B] hover:bg-[#E7EDE6]"
              >
                Mostrar todos os números
              </button>
            ) : null}
          </div>
        ) : (
          <div
            aria-label="Grade de Números da Campanha"
            className="mt-5 grid grid-cols-5 gap-2 sm:grid-cols-8 md:grid-cols-10"
          >
            {filteredNumbers.map((item) => {
              const isSelected = selectedSet.has(item.number);
              const isWinnerNumber = winner?.number === item.number;

              let stateClasses =
                "border-[#DCE3DC] border-b-2 border-b-[#B8C7BC] bg-white text-[#0F231B] hover:border-[#146C43] hover:border-b-[#146C43] hover:bg-[#E6F4EC]";
              let statusText = "Disponível";

              if (isWinnerNumber) {
                stateClasses =
                  "border-[#D97706] border-b-2 bg-[#FEF3C7] text-[#92400E] ring-2 ring-[#F59E0B] ring-offset-1";
                statusText =
                  item.status === "PAID"
                    ? "Pago (Ganhador)"
                    : item.status === "RESERVED"
                      ? "Reservado (Ganhador)"
                      : "Ganhador";
              } else if (!isActive && item.status === "AVAILABLE") {
                stateClasses =
                  "border-[#DCE3DC] bg-[#F4F6F3] text-[#4C6057] cursor-default";
              } else if (isSelected) {
                stateClasses =
                  "border-[#146C43] border-b-2 border-b-[#0B4A2D] bg-[#146C43] text-white shadow-xs";
                statusText = "Selecionado";
              } else if (item.status === "RESERVED") {
                stateClasses =
                  "border-[#F59E0B]/70 border-b-2 border-b-[#D97706]/80 bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]";
                statusText = "Reservado";
              } else if (item.status === "PAID") {
                stateClasses =
                  "border-[#DCE3DC] border-b-2 border-b-[#CBD5E1] bg-[#EEF2F6] text-[#475569] hover:bg-[#E2E8F0]";
                statusText = "Pago";
              }

              return (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => handleNumberClick(item)}
                  aria-pressed={item.status === "AVAILABLE" && isActive ? isSelected : undefined}
                  aria-label={`Número ${item.label} — ${statusText}`}
                  data-status={isSelected ? "SELECTED" : item.status}
                  className={`font-mono tabular-nums min-h-11 rounded-xl border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146C43] ${stateClasses}`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Barra fixa de resumo do Pedido */}
      {isActive ? (
        <aside
          aria-label="Resumo do Pedido"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[#DCE3DC] bg-white/95 shadow-lg backdrop-blur"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="text-sm font-medium text-[#4C6057]">
                  Números selecionados:{" "}
                  <strong
                    data-testid="selected-count"
                    className="font-mono tabular-nums text-base font-bold text-[#0F231B]"
                  >
                    {selectedItems.length}
                  </strong>
                  <span className="text-xs text-[#4C6057]">
                    {" "}
                    (máx. {maxNumbersPerOrder})
                  </span>
                </p>
                <p className="text-sm font-medium text-[#4C6057]">
                  Valor total:{" "}
                  <strong
                    data-testid="selected-total"
                    className="font-mono tabular-nums text-lg font-bold text-[#146C43]"
                  >
                    {formatCurrencyBrl(totalCents)}
                  </strong>
                  {pricing.discountCents > 0 ? (
                    <span className="ml-2 rounded-full bg-[#E6F4EC] px-2 py-0.5 text-xs font-semibold text-[#0F5434]">
                      Combo: -{formatCurrencyBrl(pricing.discountCents)}
                    </span>
                  ) : null}
                </p>
              </div>

              {selectedItems.length > 0 ? (
                <div
                  aria-label="Lista de Números escolhidos"
                  className="mt-2 flex max-h-16 flex-wrap gap-1.5 overflow-y-auto"
                >
                  {selectedItems.map((item) => (
                    <button
                      key={item.number}
                      type="button"
                      onClick={() =>
                        setSelectedNumbers((current) =>
                          current.filter((value) => value !== item.number),
                        )
                      }
                      aria-label={`Remover Número ${item.label}`}
                      className="font-mono tabular-nums inline-flex items-center gap-1 rounded-lg border border-[#146C43]/25 bg-[#E6F4EC] px-2 py-0.5 text-xs font-semibold text-[#0F5434] hover:bg-[#D4ECDE]"
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-[#4C6057]">
                  Clique nos números disponíveis ou use a Escolha rápida para montar seu pedido.
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {selectedItems.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="min-h-10 rounded-xl border border-[#B8C7BC] bg-white px-4 py-2 text-sm font-semibold text-[#0F231B] transition-colors hover:bg-[#F4F6F3]"
                  >
                    Limpar seleção
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackMessage(null);
                      setIsCheckoutOpen(true);
                    }}
                    className="min-h-10 rounded-xl bg-[#146C43] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434]"
                  >
                    Finalizar Pedido
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </aside>
      ) : null}

      <OrderCheckoutDialog
        isOpen={isCheckoutOpen}
        campaignSlug={campaignSlug}
        totalNumbers={totalNumbers}
        selectedItems={selectedItems}
        totalCents={totalCents}
        reservationExpirationMinutes={reservationExpirationMinutes}
        acceptsCash={acceptsCash}
        acceptsCard={acceptsCard}
        cardFeeBasisPoints={cardFeeBasisPoints}
        cardMaxInstallments={cardMaxInstallments}
        sellerCode={sellerCode}
        onClose={() => setIsCheckoutOpen(false)}
        onSuccess={handleCheckoutSuccess}
        onUnavailableConflict={handleCheckoutConflict}
      />
    </div>
  );
}
