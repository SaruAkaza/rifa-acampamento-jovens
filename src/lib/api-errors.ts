import { NextResponse } from "next/server";
import type { CoreError, CoreErrorCode } from "@/core/client";

const CORE_ERROR_STATUS_MAP: Partial<Record<CoreErrorCode, number>> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INVALID_CREDENTIALS: 401,
  CAMPAIGN_NOT_FOUND: 404,
  ORGANIZATION_NOT_FOUND: 404,
  ORGANIZER_NOT_FOUND: 404,
  ORGANIZATION_SLUG_EXISTS: 409,
  ORGANIZATION_CAMPAIGN_LIMIT_REACHED: 409,
  CAMPAIGN_NOT_ACTIVE: 409,
  NUMBERS_UNAVAILABLE: 409,
  PAYMENT_METHOD_NOT_AVAILABLE: 409,
  PIX_NOT_CONFIGURED: 409,
  CARD_NOT_CONFIGURED: 409,
  ORGANIZER_EMAIL_EXISTS: 409,
  SELLER_CODE_EXISTS: 409,
  SELLER_NOT_FOUND: 404,
  CAMPAIGN_SLUG_EXISTS: 409,
  INVALID_TOTAL_NUMBERS_REDUCTION: 409,
  ORDER_NOT_FOUND: 404,
  ORDER_NOT_PAYABLE: 409,
  SIMULATOR_DISABLED: 403,
  PIX_GATEWAY_ERROR: 502,
  CARD_GATEWAY_ERROR: 502,
  INVALID_WEBHOOK: 401,
  PAYMENT_AMOUNT_MISMATCH: 422,
  PAYMENT_CONFLICT: 409,
  ORDER_NOT_CANCELLABLE: 409,
  ORDER_NOT_PAID: 409,
  INVALID_WHATSAPP_STATUS: 400,
  INVALID_WINNER_NUMBER: 400,
  NO_PAID_NUMBERS_FOR_DRAW: 409,
};

export function coreErrorResponse(error: CoreError): NextResponse {
  const status = CORE_ERROR_STATUS_MAP[error.code] ?? 400;
  return NextResponse.json({ error }, { status });
}

export function invalidJsonResponse(): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: "INVALID_REQUEST",
        message: "Envie os dados em JSON válido.",
      },
    },
    { status: 400 },
  );
}

export function internalErrorResponse(message: string): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message,
      },
    },
    { status: 500 },
  );
}
