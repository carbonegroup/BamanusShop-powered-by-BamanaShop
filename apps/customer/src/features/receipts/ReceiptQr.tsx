import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import QRCode from "qrcode/lib/core/qrcode";

interface ReceiptQrProps {
  value: string;
  size?: number;
}

/**
 * QR de reçu rendu en Views (aucun module natif supplémentaire).
 * Le payload est signé par la base au moment de la vérification : le QR
 * n'est qu'un transport lisible, pas une preuve.
 */
export function ReceiptQr({ value, size = 176 }: ReceiptQrProps) {
  const modules = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: "M" });
      return { size: qr.modules.size, data: qr.modules.data };
    } catch {
      return null;
    }
  }, [value]);

  if (!modules) return null;

  const cell = size / modules.size;

  return (
    <View
      style={[styles.frame, { width: size + 24, height: size + 24 }]}
      accessible
      accessibilityLabel="QR code du reçu"
    >
      {Array.from({ length: modules.size }).map((_, row) => (
        <View key={`r-${row}`} style={{ flexDirection: "row", height: cell }}>
          {Array.from({ length: modules.size }).map((__, column) => (
            <View
              key={`c-${column}`}
              style={{
                width: cell,
                height: cell,
                backgroundColor: modules.data[row * modules.size + column]
                  ? "#111111"
                  : "#FFFFFF",
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: "center",
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },
});
