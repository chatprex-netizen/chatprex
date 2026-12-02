import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { requireAuth } from './auth-middleware.js';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.resolve(__dirname, '../uploads');

const ALLOWED_MIMES = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

router.post('/api/uploads', requireAuth, async (req, res) => {
  try {
    const { dataUrl, folder = 'general' } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      return res.status(400).json({ error: 'Se requiere una imagen válida en formato Data URL.' });
    }

    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Formato de imagen inválido.' });
    }

    const mimeType = match[1].toLowerCase();
    const base64Data = match[2];
    const ext = ALLOWED_MIMES[mimeType];
    if (!ext) {
      return res.status(400).json({ error: 'Tipo de imagen no permitido. Usa JPG, PNG, WEBP o GIF.' });
    }

    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > MAX_BYTES) {
      return res.status(413).json({ error: 'La imagen excede el tamaño máximo permitido (8 MB).' });
    }

    // Opción 1: Subir a Cloudinary si está configurado en variables de entorno
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET;
    if (cloudName && uploadPreset) {
      const formData = new FormData();
      formData.append('file', dataUrl);
      formData.append('upload_preset', uploadPreset);
      formData.append('folder', `casaya/${folder.replace(/[^a-z0-9_-]/gi, '') || 'general'}`);

      const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
        method: 'POST',
        body: formData,
      });
      if (cloudRes.ok) {
        const cloudData = await cloudRes.json();
        return res.status(201).json({
          success: true,
          url: cloudData.secure_url,
          storage: 'cloudinary',
          size: buffer.length,
        });
      }
    }

    // Opción 2: Almacenamiento local persistente en volumen Docker (/app/uploads)
    const safeFolder = String(folder).replace(/[^a-z0-9_-]/gi, '') || 'general';
    const targetDir = path.join(UPLOAD_DIR, safeFolder);
    ensureDir(targetDir);

    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    const filePath = path.join(targetDir, uniqueName);
    await fs.promises.writeFile(filePath, buffer);

    res.status(201).json({
      success: true,
      url: `/uploads/${safeFolder}/${uniqueName}`,
      storage: 'local',
      size: buffer.length,
    });
  } catch (err) {
    console.error('[Upload Error]', err.message);
    res.status(500).json({ error: 'Error al almacenar la imagen.' });
  }
});

export default router;
