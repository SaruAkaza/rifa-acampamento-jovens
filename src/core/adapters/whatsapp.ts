// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

import type { WhatsappNotifier } from "../types";

export interface EvolutionWhatsappNotifierOptions {
  baseUrl: string;
  apiKey: string;
  instance: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Adaptador de envio automático de WhatsApp via Evolution API (`/message/sendText/{instance}`).
 * Só é ativado quando `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_INSTANCE` estiverem configurados.
 */
export function createEvolutionWhatsappNotifier(
  options: EvolutionWhatsappNotifierOptions,
): WhatsappNotifier {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const normalizedBase = options.baseUrl.trim().replace(/\/+$/, "");
  const encodedInstance = encodeURIComponent(options.instance.trim());
  const endpoint = `${normalizedBase}/message/sendText/${encodedInstance}`;

  return {
    async send(message) {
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
      }
    },
  };
}
