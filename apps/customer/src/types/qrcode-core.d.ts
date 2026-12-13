declare module "qrcode/lib/core/qrcode" {
  export interface QrModules {
    size: number;
    data: Uint8Array;
  }

  export interface QrCode {
    modules: QrModules;
  }

  export function create(
    data: string,
    options?: {
      version?: number;
      errorCorrectionLevel?: "L" | "M" | "Q" | "H";
      maskPattern?: number;
    },
  ): QrCode;

  const QRCode: { create: typeof create };
  export default QRCode;
}
