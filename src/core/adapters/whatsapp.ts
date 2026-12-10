// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

import type { WhatsappNotifier } from "../types";

export const DEFAULT_EVOLUTION_COOLDOWN_MS = 20_000;

export interface EvolutionWhatsappNotifierOptions {
  baseUrl: string;
  apiKey: string;
  instance: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Intervalo mínimo (em ms) entre um disparo e o próximo. Padrão: 20000 (20s). */
  cooldownMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
  nowImpl?: () => number;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Adaptador de envio automático de WhatsApp via Evolution API (`/message/sendText/{instance}`).
 * Só é ativado quando `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_INSTANCE` estiverem configurados.
 * Serializa os disparos em fila respeitando um cooldown mínimo entre mensagens.
 */
export function createEvolutionWhatsappNotifier(
  options: EvolutionWhatsappNotifierOptions,
): WhatsappNotifier {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const cooldownMs = Math.max(0, options.cooldownMs ?? DEFAULT_EVOLUTION_COOLDOWN_MS);
  const sleepImpl = options.sleepImpl ?? defaultSleep;
  const nowImpl = options.nowImpl ?? Date.now;
  const normalizedBase = options.baseUrl.trim().replace(/\/+$/, "");
  const encodedInstance = encodeURIComponent(options.instance.trim());
  const endpoint = `${normalizedBase}/message/sendText/${encodedInstance}`;

  let queueTail: Promise<void> = Promise.resolve();
  let lastDispatchedAt: number | null = null;

  async function dispatchNow(message: { to: string; text: string }): Promise<void> {
    if (cooldownMs > 0 && lastDispatchedAt !== null) {
      const elapsed = nowImpl() - lastDispatchedAt;
      const remaining = cooldownMs - elapsed;
      if (remaining > 0) {
        await sleepImpl(remaining);
      }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: options.apiKey.trim(),
        },
        body: JSON.stringify({
          number: message.to,
          text: message.text,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(
          `Evolution API respondeu ${response.status}: ${detail.slice(0, 300)}`,
        );
      }
    } finally {
      clearTimeout(timer);
      lastDispatchedAt = nowImpl();
    }
  }

  return {
    send(message) {
      const run = queueTail.then(() => dispatchNow(message));
      queueTail = run.then(
        () => undefined,
        () => undefined,
      );
      return run;
    },
  };
}
