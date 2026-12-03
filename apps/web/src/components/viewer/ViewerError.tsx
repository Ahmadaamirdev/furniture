import { Button } from '@furniture/ui';

export interface ViewerErrorProps {
  readonly message: string;
  readonly onRetry?: () => void;
}

export function ViewerError({ message, onRetry }: ViewerErrorProps) {
  return (
    <div
      role="alert"
      className="flex h-full w-full flex-col items-center justify-center bg-[#F3F0EB] px-6 text-center"
    >
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-stone-500">
        3D Viewer Unavailable
      </p>
      <p className="mt-2 max-w-sm text-sm text-stone-700">{message}</p>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-5"
          onClick={onRetry}
        >
          Retry 3D Load
        </Button>
      ) : null}
    </div>
  );
}
