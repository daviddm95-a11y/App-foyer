/** Réduit une photo (≤ 1280 px, JPEG ~0,75) pour qu'elle tienne dans la base sans l'alourdir. */
export async function compressImage(file: File, max = 1280, quality = 0.75): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choisissez une image (photo ou capture).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Image illisible'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let q = quality;
    let out = c.toDataURL('image/jpeg', q);
    while (out.length > 600_000 && q > 0.35) {
      q -= 0.1;
      out = c.toDataURL('image/jpeg', q);
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
