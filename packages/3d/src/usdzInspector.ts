const ZIP_LOCAL_FILE_MAGIC = 0x04034b50; // "PK\x03\x04"

export interface UsdzInspectionMetrics {
  readonly isZipContainer: boolean;
  readonly fileSizeBytes: number;
}

/**
 * Validates that a `.usdz` payload has a valid ZIP container signature.
 * USDZ packages for iOS AR Quick Look are uncompressed, 64-byte-aligned ZIP archives.
 */
export function inspectUsdzBytes(bytes: Uint8Array): UsdzInspectionMetrics {
  if (bytes.byteLength < 30) {
    throw new Error('USDZ file is too small to be a valid archive.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const signature = view.getUint32(0, true);
  if (signature !== ZIP_LOCAL_FILE_MAGIC) {
    throw new Error('Invalid USDZ signature; expected a USDZ ZIP archive.');
  }

  return {
    isZipContainer: true,
    fileSizeBytes: bytes.byteLength,
  };
}
