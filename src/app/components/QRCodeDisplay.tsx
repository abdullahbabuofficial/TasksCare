import { Card } from "./ui/card";

interface QRCodeDisplayProps {
  value: string;
  size?: number;
}

export function QRCodeDisplay({ value, size = 200 }: QRCodeDisplayProps) {
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(value)}`;

  return (
    <Card className="inline-flex max-w-full items-center justify-center p-4">
      <img
        src={qrCodeUrl}
        alt="QR Code"
        className="h-auto max-w-full rounded-lg"
        width={size}
        height={size}
      />
    </Card>
  );
}
