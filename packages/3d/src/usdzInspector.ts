import type { UsdzInspectionMetrics } from '@furniture/types';

const ZIP_LOCAL_FILE_MAGIC = 0x04034b50; // "PK\x03\x04"
const ZIP_CENTRAL_DIR_MAGIC = 0x02014b50; // "PK\x01\x02"
const ZIP_EOCD_MAGIC = 0x06054b50; // "PK\x05\x06"

function findEndOfCentralDirectory(
  bytes: Uint8Array,
  view: DataView,
): number {
  const minOffset = Math.max(0, bytes.byteLength - 65_557);
  for (let offset = bytes.byteLength - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) === ZIP_EOCD_MAGIC) {
      return offset;
    }
  }
  return -1;
}

/**
 * Validates a `.usdz` package structure by inspecting the ZIP End of Central
 * Directory, Central Directory entries, root `.usd`/`.usda`/`.usdc` scene file,
 * uncompressed storage method (required by Apple AR Quick Look), and 64-byte
 * data-offset alignment.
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

  const eocdOffset = findEndOfCentralDirectory(bytes, view);
  if (eocdOffset === -1) {
    throw new Error('USDZ ZIP archive is missing End of Central Directory record.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (
    totalEntries === 0 ||
    centralDirOffset + centralDirSize > bytes.byteLength
  ) {
    throw new Error('USDZ ZIP Central Directory is empty or truncated.');
  }

  const decoder = new TextDecoder('utf-8');
  let cursor = centralDirOffset;
  let rootUsdFilename: string | undefined;
  let isUncompressed = true;
  let isAligned64Byte = true;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > bytes.byteLength) {
      throw new Error('USDZ Central Directory entry is truncated.');
    }
    if (view.getUint32(cursor, true) !== ZIP_CENTRAL_DIR_MAGIC) {
      throw new Error('Corrupt USDZ Central Directory entry header.');
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const filenameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    if (cursor + 46 + filenameLen > bytes.byteLength) {
      throw new Error('USDZ entry filename exceeds archive bounds.');
    }

    const filename = decoder.decode(
      bytes.subarray(cursor + 46, cursor + 46 + filenameLen),
    );
    if (filename.includes('..')) {
      throw new Error(`Unsafe path traversal entry "${filename}" in USDZ archive.`);
    }

    if (compressionMethod !== 0) {
      isUncompressed = false;
    }

    if (localHeaderOffset + 30 > bytes.byteLength) {
      throw new Error(`USDZ entry "${filename}" local header is out of bounds.`);
    }
    if (view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_FILE_MAGIC) {
      throw new Error(`USDZ entry "${filename}" local header signature invalid.`);
    }

    const localFilenameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataOffset = localHeaderOffset + 30 + localFilenameLen + localExtraLen;
    if (dataOffset + compressedSize > bytes.byteLength) {
      throw new Error(`USDZ entry "${filename}" payload exceeds archive length.`);
    }
    if (uncompressedSize > 0 && dataOffset % 64 !== 0) {
      isAligned64Byte = false;
    }

    const lower = filename.toLowerCase();
    if (
      !rootUsdFilename &&
      (lower.endsWith('.usdc') || lower.endsWith('.usda') || lower.endsWith('.usd'))
    ) {
      rootUsdFilename = filename;
    }

    cursor += 46 + filenameLen + extraLen + commentLen;
  }

  if (!rootUsdFilename) {
    throw new Error(
      'USDZ archive contains no root USD scene file (.usdc, .usda, or .usd).',
    );
  }

  if (!isUncompressed) {
    throw new Error(
      'USDZ entries must be uncompressed (STORE method 0) for Apple AR Quick Look compatibility.',
    );
  }

  return {
    isZipContainer: true,
    fileSizeBytes: bytes.byteLength,
    entryCount: totalEntries,
    hasRootUsd: true,
    rootUsdFilename,
    isUncompressed,
    isAligned64Byte,
  };
}
