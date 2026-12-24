import { useEffect, useState } from "react";
import { QrCode } from "lucide-react";
import { Card } from "./ui/card";

interface QRCodeDisplayProps {
  value: string;
  size?: number;
}

export function QRCodeDisplay({ value, size = 200 }: QRCodeDisplayProps) {
  const [failed, setFailed] = useState(false);
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(value)}`;

  useEffect(() => {
    setFailed(false);
  }, [qrCodeUrl]);

  return (
    <Card className="inline-flex max-w-full gap-0 items-center justify-center p-3 sm:p-4">
      {failed ? (
        <div
          role="img"
          aria-label="QR code unavailable"
          className="flex aspect-square w-44 max-h-[45dvh] max-w-full flex-col items-center justify-center gap-2 rounded-xl bg-muted/50 p-4 text-center"
        >
          <QrCode className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs font-medium text-muted-foreground">
            QR code unavailable
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-center rounded-xl bg-white p-3">
          <img
            src={qrCodeUrl}
            alt="QR Code"
            className="aspect-square max-h-[45dvh] w-auto max-w-full rounded-sm object-contain"
            width={size}
            height={size}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
          />
        </div>
      )}
    </Card>
  );
}
