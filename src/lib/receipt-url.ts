function resolveReceiptBaseUrl(fallbackOrigin: string): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return fallbackOrigin.replace(/\/+$/, "");
}

/**
 * Resolve a URL base pública usada para montar o link do Comprovante
 * em mensagens de confirmação no WhatsApp.
 */
export function resolveReceiptBaseUrlFromRequest(request: Request): string {
  return resolveReceiptBaseUrl(new URL(request.url).origin);
}

/**
 * Resolve a URL base pública a partir dos headers de uma Server Page do Next.js.
 */
export function resolveReceiptBaseUrlFromHeaders(headerStore: Headers): string {
  const forwardedHost = headerStore.get("x-forwarded-host")?.trim();
  const host = forwardedHost || headerStore.get("host")?.trim();
  const proto = headerStore.get("x-forwarded-proto")?.trim() || "http";
  return resolveReceiptBaseUrl(host ? `${proto}://${host}` : "");
}
