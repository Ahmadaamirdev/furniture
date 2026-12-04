import Link from 'next/link';
import { ErrorState } from '@furniture/ui';

export default function NotFound() {
  return (
    <ErrorState
      title="Piece unavailable"
      message="This furniture page could not be found."
      action={<Link href="/" className="underline">Back to Catalogue</Link>}
    />
  );
}
