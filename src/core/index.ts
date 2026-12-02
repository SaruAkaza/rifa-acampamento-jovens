// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Matheus Izaias (@SaruAkaza)

export { createCore } from "./core";
export * from "./client";
export { createLocalPreviewMailer, createResendMailer } from "./adapters/email";
export { createEvolutionWhatsappNotifier } from "./adapters/whatsapp";
export {
  createMercadoPagoPixGateway,
  createSimulatedPixGateway,
  verifyMercadoPagoSignature,
} from "./adapters/pix-gateway";
export type {
  Core,
  CoreDependencies,
  CoreLogger,
  EmailMessage,
  EmailNotifier,
  PixGateway,
  PixWebhookRequest,
  WhatsappMessage,
  WhatsappNotifier,
} from "./types";
