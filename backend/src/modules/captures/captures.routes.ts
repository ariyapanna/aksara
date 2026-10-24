import express, { Router } from 'express';
import { AppError } from '../../shared/exceptions/AppError';
import { requireDeviceKey } from '../../shared/middlewares/deviceAuth';
import { capturesService } from './captures.services';

const router = Router();

// POST /captures  (dari app) — meminta Pi memotret; membalas {photoPath}
router.post('/', async (_req, res) => {
  res.status(201).json(await capturesService.request());
});

// POST /captures/:captureId/photo  (dari Pi) — body: bytes gambar mentah
router.post(
  '/:captureId/photo',
  requireDeviceKey,
  express.raw({ type: 'image/*', limit: '5mb' }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      throw new AppError('Body harus berisi gambar (Content-Type: image/*)', {
        statusCode: 400,
        code: 'INVALID_PHOTO',
      });
    }

    res.status(201).json(await capturesService.fulfil(String(req.params.captureId), req.body));
  },
);

export default router;
