'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button, ErrorState } from '@furniture/ui';

export default function StorefrontError({ reset }: { readonly reset: () => void }) {
  const router = useRouter();
  const [retrying, startTransition] = useTransition();

  return (
    <ErrorState
      title="Collection temporarily unavailable"
      message="We could not load the catalogue. Please try again."
      action={
        <div className="flex items-center justify-center gap-4">
          <Button
            variant="outline"
            size="sm"
            disabled={retrying}
            onClick={() => startTransition(() => {
              router.refresh();
              reset();
            })}
          >
            Try Again
          </Button>
          <Link href="/" className="underline">Back to Catalogue</Link>
        </div>
      }
    />
  );
}
