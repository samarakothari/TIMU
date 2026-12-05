import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { config } from '../config.js';
import { one } from '../db/index.js';
import { ah, bad } from '../lib/errors.js';
import { requireActive } from '../lib/auth.js';
import { hit } from '../lib/ratelimit.js';

const r = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif|heic|heif|avif)$/.test(file.mimetype)),
});

/**
 * Images are re-encoded server-side: this strips EXIF/GPS metadata (location
 * privacy), normalises orientation, caps dimensions and rejects anything that
 * isn't really an image. Stored on local disk by default; mount a volume or put
 * a CDN in front of /uploads in production.
 */
r.post('/', requireActive, upload.single('file'), ah(async (req, res) => {
  hit('upload', req.user.id);
  if (!req.file) throw bad('Choose a JPG, PNG, WEBP or GIF image up to 8 MB.');
  const kind = req.query.kind === 'avatar' ? 'avatar' : 'post';
  let img;
  try {
    const pipeline = sharp(req.file.buffer, { failOn: 'error', limitInputPixels: 40e6 }).rotate();
    img = kind === 'avatar'
      ? pipeline.resize(400, 400, { fit: 'cover' })
      : pipeline.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });
    img = await img.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  } catch {
    throw bad('That file couldn’t be read as an image.');
  }
  const name = `${crypto.randomUUID()}.webp`;
  const sub = new Date().toISOString().slice(0, 7);
  const dir = path.join(config.uploadDir, sub);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), img.data);
  const url = `${config.publicUploadBase}/${sub}/${name}`;
  const row = await one(`INSERT INTO uploads(user_id, url, width, height) VALUES ($1,$2,$3,$4) RETURNING *`, [req.user.id, url, img.info.width, img.info.height]);
  res.status(201).json({ url: row.url, width: row.width, height: row.height });
}));

export default r;
