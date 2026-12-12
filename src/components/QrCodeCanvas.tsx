import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeCanvas({ value, size = 148 }: { value: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#0B0F17', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-400"
      >
        Generating QR…
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR verification code for ${value}`}
      width={size}
      height={size}
      className="rounded-xl border border-gray-200 bg-white p-1.5 shadow-sm"
    />
  );
}
