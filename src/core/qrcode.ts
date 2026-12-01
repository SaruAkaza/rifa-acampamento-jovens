import QRCode from "qrcode";

/**
 * Gera a imagem QR Code em Data URL PNG para exibição local imediata.
 */
export async function generatePixQrCodeDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 320,
    color: {
      dark: "#122620",
      light: "#FFFFFF",
    },
  });
}
