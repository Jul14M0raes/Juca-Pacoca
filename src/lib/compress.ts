// Compacta fotos no aparelho antes de enviar: lado maior até 1600 px, formato WebP.
// Foto de celular (3–6 MB) vira algumas centenas de KB. PDF vai como está:
// ponytail: compactar PDF exigiria biblioteca pesada; o limite de tamanho abaixo segura os exageros.

export const MAX_UPLOAD = 15 * 1024 * 1024;

export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

export async function compressImage(file: File, max = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  // imageOrientation: foto tirada em pé continua em pé.
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width, height } = fitWithin(bmp.width, bmp.height, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, width, height);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', quality));
  // Se não ficou menor (ou o navegador não fez WebP), manda o original.
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
}
