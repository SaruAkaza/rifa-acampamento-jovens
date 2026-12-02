import fs from "node:fs/promises";
import path from "node:path";
import type { CoreLogger, EmailMessage, EmailNotifier } from "../types";

export interface LocalPreviewMailer extends EmailNotifier {
  /** E-mails registrados nesta instância (útil para inspeção em testes e desenvolvimento). */
  readonly previews: EmailMessage[];
}

/**
 * Adaptador de Preview/Log Local: não envia nada para fora; registra cada e-mail
 * em memória, no log e (opcionalmente) como arquivo `.html` para abrir no navegador.
 */
export function createLocalPreviewMailer(options?: {
  outputDir?: string;
  logger?: CoreLogger;
  maxInMemory?: number;
}): LocalPreviewMailer {
  const previews: EmailMessage[] = [];
  const maxInMemory = options?.maxInMemory ?? 50;

  return {
    previews,
    async send(message) {
      previews.push(message);
      if (maxInMemory > 0 && previews.length > maxInMemory) {
        previews.shift();
      }

      let savedPath: string | null = null;
      if (options?.outputDir) {
        await fs.mkdir(options.outputDir, { recursive: true });
        const safeSubject = message.subject
          .normalize("NFD")
          .replace(/[^\w-]+/g, "-")
          .slice(0, 60);
        savedPath = path.join(options.outputDir, `${Date.now()}-${safeSubject}.html`);
        await fs.writeFile(savedPath, message.html, "utf8");
      }

      options?.logger?.info(
        `[e-mail preview] Para: ${message.to} | Assunto: ${message.subject}${
          savedPath ? ` | Arquivo: ${savedPath}` : ""
        }\n${message.text}`,
      );
    },
  };
}

/**
 * Adaptador de produção usando o plano gratuito do Resend (https://resend.com).
 */
export function createResendMailer(options: {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
}): EmailNotifier {
  const fetchImpl = options.fetchImpl ?? fetch;

  return {
    async send(message) {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: options.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
      });

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Resend respondeu ${response.status}: ${detail.slice(0, 300)}`);
      }
    },
  };
}
