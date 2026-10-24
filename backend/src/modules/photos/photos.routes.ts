import express, { Router } from 'express';
import { AppError } from '../../shared/exceptions/AppError';
import { photosService } from './photos.services';

const router = Router();

// POST /photos  — body: bytes gambar mentah (Content-Type: image/jpeg|png|webp)
router.post(
  '/',
  express.raw({ type: 'image/*', limit: '5mb' }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new AppError('Body harus berisi gambar (Content-Type: image/*)', {
        statusCode: 400,
        code: 'INVALID_PHOTO',
      });
    }

    res.status(201).json(await photosService.save(req.body));
  },
);

export default router;
