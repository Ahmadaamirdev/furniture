import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Button, Surface } from '@furniture/ui';

export interface ArQrModalProps {
  readonly open: boolean;
  readonly productName: string;
  readonly shareUrl: string;
  readonly onClose: () => void;
}

export function ArQrModal({
  open,
  productName,
  shareUrl,
  onClose,
}: ArQrModalProps) {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setError(null);
    QRCode.toString(shareUrl, {
      type: 'svg',
      margin: 1,
      width: 220,
      color: {
        dark: '#1C1917',
        light: '#FFFFFF',
      },
    })
      .then((svg) => {
        if (!cancelled) {
          setQrSvg(svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to generate QR code for this URL.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, shareUrl]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ar-qr-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <Surface
        className="w-full max-w-sm p-6 shadow-xl"
      >
        <div onClick={(e) => e.stopPropagation()} className="space-y-4">
          <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-stone-500">
                Mobile AR Handoff
              </p>
              <h3
                id="ar-qr-title"
                className="mt-1 font-serif text-xl text-stone-900"
              >
                View {productName} in Your Room
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR dialog"
              className="text-sm text-stone-400 hover:text-stone-900 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <p className="text-xs leading-relaxed text-stone-600">
            Point your iPhone or Android camera at this code to open the
            1:1 scale AR view directly on your mobile device.
          </p>

          <div className="flex items-center justify-center border border-stone-200 bg-white p-5">
            {error ? (
              <p className="text-xs text-stone-500">{error}</p>
            ) : qrSvg ? (
              <div
                aria-label={`QR code for ${productName}`}
                className="h-52 w-52 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="h-52 w-52 animate-pulse bg-stone-100" />
            )}
          </div>

          <p className="truncate border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] text-stone-500">
            {shareUrl}
          </p>

          <div className="flex justify-end">
            <Button variant="outline" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Surface>
    </div>
  );
}
