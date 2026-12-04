export type SupportedRasterImageFormat = 'jpeg' | 'png' | 'webp';

export interface RasterImageInspection {
  readonly format: SupportedRasterImageFormat;
  readonly contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  readonly extension: '.jpg' | '.png' | '.webp';
  readonly width: number;
  readonly height: number;
  readonly fileSizeBytes: number;
}

const MAX_IMAGE_DIMENSION = 16_384;

function assertValidDimensions(width: number, height: number, format: string): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_DIMENSION ||
    height > MAX_IMAGE_DIMENSION
  ) {
    throw new Error(
      `Decoded ${format} dimensions (${width}×${height}) are invalid or exceed ${MAX_IMAGE_DIMENSION}px.`,
    );
  }
}

function inspectPng(bytes: Uint8Array, view: DataView): RasterImageInspection {
  if (bytes.byteLength < 24) {
    throw new Error('PNG file is truncated before IHDR dimensions.');
  }
  const chunkType =
    String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
  if (chunkType !== 'IHDR') {
    throw new Error('PNG file is missing leading IHDR chunk.');
  }
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  assertValidDimensions(width, height, 'PNG');
  return {
    format: 'png',
    contentType: 'image/png',
    extension: '.png',
    width,
    height,
    fileSizeBytes: bytes.byteLength,
  };
}

function inspectJpeg(bytes: Uint8Array, view: DataView): RasterImageInspection {
  let offset = 2;
  while (offset < bytes.byteLength) {
    while (offset < bytes.byteLength && bytes[offset] === 0xff) {
      offset++;
    }
    if (offset >= bytes.byteLength) break;

    const marker = bytes[offset]!;
    offset++;

    // Standalone markers without length
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }
    // EOI or SOS (image scan data follows SOS)
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }

    if (offset + 2 > bytes.byteLength) {
      throw new Error('JPEG segment header is truncated.');
    }
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) {
      throw new Error('JPEG segment length is invalid or truncated.');
    }

    const isSofMarker =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);

    if (isSofMarker) {
      if (segmentLength < 7 || offset + 7 > bytes.byteLength) {
        throw new Error('JPEG SOF frame header is truncated.');
      }
      const height = view.getUint16(offset + 3, false);
      const width = view.getUint16(offset + 5, false);
      assertValidDimensions(width, height, 'JPEG');
      return {
        format: 'jpeg',
        contentType: 'image/jpeg',
        extension: '.jpg',
        width,
        height,
        fileSizeBytes: bytes.byteLength,
      };
    }

    offset += segmentLength;
  }

  throw new Error('JPEG file is missing a valid Start-of-Frame dimension header.');
}

function inspectWebp(bytes: Uint8Array, view: DataView): RasterImageInspection {
  if (bytes.byteLength < 30) {
    throw new Error('WebP file is too small to contain header dimensions.');
  }

  const chunkHeader = String.fromCharCode(
    bytes[12]!,
    bytes[13]!,
    bytes[14]!,
    bytes[15]!,
  );

  let width = 0;
  let height = 0;

  if (chunkHeader === 'VP8 ') {
    if (
      bytes[23] !== 0x9d ||
      bytes[24] !== 0x01 ||
      bytes[25] !== 0x2a
    ) {
      throw new Error('Invalid WebP VP8 keyframe signature.');
    }
    width = view.getUint16(26, true) & 0x3fff;
    height = view.getUint16(28, true) & 0x3fff;
  } else if (chunkHeader === 'VP8L') {
    if (bytes[20] !== 0x2f) {
      throw new Error('Invalid WebP VP8L lossless signature.');
    }
    const bits = view.getUint32(21, true);
    width = (bits & 0x3fff) + 1;
    height = ((bits >> 14) & 0x3fff) + 1;
  } else if (chunkHeader === 'VP8X') {
    width =
      1 +
      ((bytes[24] ?? 0) | ((bytes[25] ?? 0) << 8) | ((bytes[26] ?? 0) << 16));
    height =
      1 +
      ((bytes[27] ?? 0) | ((bytes[28] ?? 0) << 8) | ((bytes[29] ?? 0) << 16));
  } else {
    throw new Error(`Unsupported WebP chunk type "${chunkHeader}".`);
  }

  assertValidDimensions(width, height, 'WebP');
  return {
    format: 'webp',
    contentType: 'image/webp',
    extension: '.webp',
    width,
    height,
    fileSizeBytes: bytes.byteLength,
  };
}

/**
 * Decodes raster image binary headers (JPEG, PNG, WebP) from magic bytes,
 * rejecting active-content formats (e.g. SVG, HTML) and mismatched extensions.
 */
export function inspectRasterImageBytes(bytes: Uint8Array): RasterImageInspection {
  if (bytes.byteLength < 12) {
    throw new Error('Image file is too small or empty.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return inspectPng(bytes, view);
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return inspectJpeg(bytes, view);
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return inspectWebp(bytes, view);
  }

  throw new Error(
    'Unsupported or unrecognized image format. Upload a valid JPEG, PNG, or WebP raster photograph.',
  );
}
