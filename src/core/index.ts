export { createCore } from "./core";
export * from "./client";
export { createLocalPreviewMailer, createResendMailer } from "./adapters/email";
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
} from "./types";
