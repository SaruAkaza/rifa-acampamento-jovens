"use client";

import { useState } from "react";
import type {
  CampaignWinnerResult,
  OrganizerCampaignSummary,
} from "@/core/client";

function formatDateTimeBr(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function OrganizerCampaignDrawCard({
  campaign,
  onWinnerUpdated,
}: {
  campaign: OrganizerCampaignSummary;
  onWinnerUpdated: () => void;
}) {
  const [confirmingRandom, setConfirmingRandom] = useState(false);
  const [closeOnRandom, setCloseOnRandom] = useState(true);
  const [manualNumber, setManualNumber] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [closeOnManual, setCloseOnManual] = useState(true);
  const [submitting, setSubmitting] = useState<"RANDOM" | "MANUAL" | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const paidCount = campaign.counters.paid;
  const winner = campaign.winner;

  async function handleRandomDraw() {
    setSubmitting("RANDOM");
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/organizador/campanhas/${campaign.id}/sorteio/aleatorio`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ closeCampaign: closeOnRandom }),
        },
      );
      const data = (await response.json()) as {
        result?: CampaignWinnerResult;
        error?: { message?: string };
      };

      if (!response.ok || !data.result) {
        setFeedback({
          type: "error",
          text:
            data.error?.message ||
            "Não foi possível executar o sorteio aleatório.",
        });
        return;
      }

      setConfirmingRandom(false);
      const w = data.result.winner;
      setFeedback({
        type: "success",
        text: `Número ${w.label} sorteado com sucesso${w.participantName ? ` — Ganhador: ${w.participantName}` : ""}.`,
      });
      onWinnerUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao executar o sorteio aleatório.",
      });
    } finally {
      setSubmitting(null);
    }
  }

  async function handleManualRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedNumber = Number(manualNumber.trim());
    if (!Number.isInteger(parsedNumber)) {
      setFeedback({
        type: "error",
        text: `Informe um Número inteiro entre 1 e ${campaign.totalNumbers}.`,
      });
      return;
    }

    setSubmitting("MANUAL");
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/organizador/campanhas/${campaign.id}/sorteio/manual`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            number: parsedNumber,
            note: manualNote.trim() || null,
            closeCampaign: closeOnManual,
          }),
        },
      );
      const data = (await response.json()) as {
        result?: CampaignWinnerResult;
        error?: { message?: string };
      };

      if (!response.ok || !data.result) {
        setFeedback({
          type: "error",
          text:
            data.error?.message ||
            "Não foi possível registrar o Número ganhador.",
        });
        return;
      }

      const w = data.result.winner;
      if (w.warning) {
        setFeedback({
          type: "warning",
          text: `${w.warning}${w.participantName ? ` Participante vinculado: ${w.participantName}.` : ""}`,
        });
      } else {
        setFeedback({
          type: "success",
          text: `Ganhador registrado: Número ${w.label}${w.participantName ? ` — ${w.participantName}` : ""}.`,
        });
      }
      onWinnerUpdated();
    } catch {
      setFeedback({
        type: "error",
        text: "Erro de conexão ao registrar o Número ganhador.",
      });
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <section
      aria-label="Sorteio e Registro de Ganhador"
      className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-[#122620]">
            Sorteio e Fechamento da Campanha
          </h2>
          <p className="mt-1 text-sm text-[#4B5D56]">
            Execute o sorteio aleatório auditável apenas entre Números Pagos ou
            registre manualmente o Número vencedor (ex.: Loteria Federal).
          </p>
        </div>

        <a
          href={`/api/organizador/campanhas/${campaign.id}/exportar-csv`}
          download
          className="inline-flex items-center justify-center rounded-xl border border-[#166534]/30 bg-[#E8F5EC] px-4 py-2 text-sm font-semibold text-[#166534] transition-colors hover:bg-[#D5EDD9]"
        >
          Exportar CSV de Pagos ({paidCount})
        </a>
      </div>

      {winner ? (
        <div className="mt-5 rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-[#F59E0B]/40 bg-white px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
                  {winner.drawMethod === "RANDOM"
                    ? "Sorteio aleatório auditável"
                    : "Registro manual"}
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    winner.numberWasPaid
                      ? "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]"
                      : "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
                  }`}
                >
                  {winner.numberWasPaid
                    ? "Número Pago confirmado"
                    : `Status no registro: ${
                        winner.audit.numberStatusAtRegistration === "RESERVED"
                          ? "Reservado (não pago)"
                          : "Disponível (não pago)"
                      }`}
                </span>
              </div>

              <p className="mt-2 text-base font-bold text-[#122620]">
                Número {winner.label}
                {winner.participantName
                  ? ` — ${winner.participantName}`
                  : " — Sem Participante vinculado"}
                {winner.orderPublicCode ? (
                  <span className="ml-2 font-mono text-xs font-medium text-[#4B5D56]">
                    (Pedido {winner.orderPublicCode})
                  </span>
                ) : null}
              </p>

              <p className="mt-1 text-xs text-[#78350F]">
                Apurado em {formatDateTimeBr(winner.drawnAt)}
                {winner.drawnByOrganizerName
                  ? ` por ${winner.drawnByOrganizerName}`
                  : ""}
              </p>

              {winner.audit.note ? (
                <p className="mt-1 text-xs text-[#78350F]">
                  Observação: {winner.audit.note}
                </p>
              ) : null}

              {winner.audit.method === "RANDOM" &&
              winner.audit.eligiblePaidCount !== null ? (
                <p className="mt-1.5 font-mono text-[11px] text-[#78350F]">
                  Auditoria: {winner.audit.eligiblePaidCount} pagos elegíveis •
                  índice {winner.audit.selectedIndex} • hash{" "}
                  {winner.audit.poolHash?.slice(0, 16)}…
                </p>
              ) : null}
            </div>
          </div>

          {winner.warning ? (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-[#F59E0B] bg-white px-3.5 py-2 text-xs font-semibold text-[#92400E]"
            >
              {winner.warning}
            </div>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "error"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
              : feedback.type === "warning"
                ? "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]"
                : "border-[#BBF7D0] bg-[#E8F5EC] text-[#166534]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {/* Bloco 1: Sorteio Aleatório Auditável */}
        <div className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4">
          <h3 className="text-sm font-bold text-[#122620]">
            Sorteio aleatório (somente Pagos)
          </h3>
          <p className="mt-1 text-xs text-[#4B5D56]">
            Seleciona 1 vencedor entre os{" "}
            <strong className="tabular-nums text-[#122620]">{paidCount}</strong>{" "}
            Números com status Pago e grava registro de auditoria.
          </p>

          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-[#122620]">
            <input
              type="checkbox"
              checked={closeOnRandom}
              onChange={(event) => setCloseOnRandom(event.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#166534]"
            />
            <span>Encerrar Campanha ao sortear</span>
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {paidCount === 0 ? (
              <p className="text-xs font-medium text-[#B45309]">
                É necessário ter pelo menos 1 Número Pago para executar o
                sorteio aleatório.
              </p>
            ) : confirmingRandom ? (
              <>
                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => void handleRandomDraw()}
                  className="rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
                >
                  {submitting === "RANDOM"
                    ? "Sorteando..."
                    : "Confirmar sorteio agora"}
                </button>
                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => setConfirmingRandom(false)}
                  className="rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#4B5D56] hover:bg-[#F8F9F6]"
                >
                  Voltar
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => setConfirmingRandom(true)}
                className="rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-50"
              >
                Sortear aleatoriamente entre Pagos
              </button>
            )}
          </div>
        </div>

        {/* Bloco 2: Registro Manual */}
        <form
          onSubmit={(event) => void handleManualRegister(event)}
          className="rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-4"
        >
          <h3 className="text-sm font-bold text-[#122620]">
            Registro manual de ganhador
          </h3>
          <p className="mt-1 text-xs text-[#4B5D56]">
            Informe o Número vencedor apurado externamente (ex.: Loteria
            Federal). O sistema valida se o Número está Pago.
          </p>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="manual-winner-number"
                className="block text-xs font-semibold text-[#122620]"
              >
                Número (1–{campaign.totalNumbers})
              </label>
              <input
                id="manual-winner-number"
                type="number"
                min={1}
                max={campaign.totalNumbers}
                required
                value={manualNumber}
                onChange={(event) => setManualNumber(event.target.value)}
                placeholder="Ex.: 42"
                className="tabular-nums mt-1 h-9 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#122620] focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="manual-winner-note"
                className="block text-xs font-semibold text-[#122620]"
              >
                Observação (opcional)
              </label>
              <input
                id="manual-winner-note"
                type="text"
                maxLength={300}
                value={manualNote}
                onChange={(event) => setManualNote(event.target.value)}
                placeholder="Ex.: Loteria Federal concurso 5900"
                className="mt-1 h-9 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#122620] focus:border-[#166534] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[#122620]">
              <input
                type="checkbox"
                checked={closeOnManual}
                onChange={(event) => setCloseOnManual(event.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#166534]"
              />
              <span>Encerrar Campanha ao registrar</span>
            </label>

            <button
              type="submit"
              disabled={submitting !== null}
              className="rounded-xl border border-[#122620] bg-[#122620] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E3A32] disabled:opacity-50"
            >
              {submitting === "MANUAL"
                ? "Registrando..."
                : "Registrar Número ganhador"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
