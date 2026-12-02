import { BACKEND_URL } from '../config';
import { getAuthHeaders } from './api-client';

/**
 * Comprime una imagen en el navegador (Canvas) y la sube a POST /api/uploads.
 * Si el backend no está disponible, devuelve la imagen comprimida como fallback.
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 1400,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Archivo de imagen inválido'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(ev.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/webp', quality);
        // Si el navegador no soporta webp en canvas, usar jpeg
        resolve(compressed.startsWith('data:image/webp') ? compressed : canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadImageFile(
  file: File,
  folder: 'properties' | 'avatars' | 'portal' | 'general' = 'general',
  options?: { maxWidth?: number; quality?: number }
): Promise<string> {
  const dataUrl = await compressImageToDataUrl(
    file,
    options?.maxWidth ?? (folder === 'avatars' ? 400 : 1400),
    options?.quality ?? 0.82
  );

  try {
    const res = await fetch(`${BACKEND_URL}/api/uploads`, {
      method: 'POST',
      headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ dataUrl, folder, filename: file.name }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.url) {
        return data.url.startsWith('http') ? data.url : `${BACKEND_URL}${data.url}`;
      }
    }
  } catch {
    // fallback silencioso a dataUrl comprimido
  }

  return dataUrl;
}
