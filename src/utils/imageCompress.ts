const MAX_OUTPUT_CHARS = 420_000;
const INITIAL_MAX_DIMENSION = 1100;
const INITIAL_QUALITY = 0.78;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
    img.src = src;
  });
}

export interface CompressImageOptions {
  maxOutputChars?: number;
  maxDimension?: number;
  initialQuality?: number;
  hardLimitChars?: number;
}

/**
 * Compresses a camera or gallery image file into a compact JPEG data URL.
 * Defaults match Firestore document limits; AI tutor can pass sharper bounds.
 */
export async function compressLessonImage(
  file: File,
  options: CompressImageOptions = {},
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('শুধু ছবি ফাইল নির্বাচন করুন।');
  }

  const maxOutputChars = options.maxOutputChars ?? MAX_OUTPUT_CHARS;
  const hardLimitChars = options.hardLimitChars ?? 490_000;

  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  let maxDim = options.maxDimension ?? INITIAL_MAX_DIMENSION;
  let quality = options.initialQuality ?? INITIAL_QUALITY;
  let result = '';

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ছবি প্রসেস করতে সমস্যা হয়েছে।');
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.width = targetW;
    canvas.height = targetH;

    // Paint white background for PNG transparency before JPEG encoding
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    result = canvas.toDataURL('image/jpeg', quality);
    if (result.length <= maxOutputChars) {
      return result;
    }

    maxDim = Math.round(maxDim * 0.8);
    quality = Math.max(0.45, quality - 0.1);
  }

  if (result.length > hardLimitChars) {
    throw new Error('ছবিটি অনেক বড়। অনুগ্রহ করে আরও ছোট বা পরিষ্কার একটি ছবি দিন।');
  }
  return result;
}
