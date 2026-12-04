import { LoadingSpinner } from '@furniture/ui';

export interface ViewerLoadingProps {
  readonly label?: string;
  readonly showScaleHint: boolean;
}

export function ViewerLoading({
  label = 'Preparing interactive 3D geometry...',
  showScaleHint,
}: ViewerLoadingProps) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#F3F0EB]/90 backdrop-blur-[1px]">
      <LoadingSpinner label={label} />
      {showScaleHint ? (
        <p className="mt-2 text-xs text-stone-500">Calibrated to real-world dimensions</p>
      ) : null}
    </div>
  );
}
