/** Read a bounded public object over the customer delivery origin. */
export async function readDeliveryAsset(url: string, limit: number, range = false): Promise<Uint8Array> {
  const response = await fetch(url, {
    redirect: 'error',
    headers: range ? { Range: 'bytes=0-0' } : undefined,
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error('Asset delivery request failed.');
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (range && value.length) return value.subarray(0, 1);
      size += value.length;
      if (size > limit) throw new Error('Asset delivery exceeded expected length.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  if (!size) throw new Error('Asset delivery returned an empty body.');
  return Buffer.concat(chunks, size);
}
