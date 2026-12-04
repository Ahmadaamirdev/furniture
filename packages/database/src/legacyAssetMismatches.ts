export const LEGACY_MISMATCHED_ASSETS: ReadonlyArray<{
  readonly productId: string;
  readonly storageKey: string;
  readonly reason: string;
}> = [
  {
    productId: 'prod-lille-lounge',
    storageKey: 'models/soren-oak-bench.glb',
    reason:
      'T03 repair: withdrew bench GLB mistakenly associated with Lille Lounge Chair.',
  },
  {
    productId: 'prod-kanso-credenza',
    storageKey: 'models/soren-oak-bench.glb',
    reason:
      'T03 repair: withdrew bench GLB mistakenly associated with Kanso Low Credenza.',
  },
];
