import type { RequestHandler } from 'express';
import { env } from '../../config/env';
import { AppError } from '../exceptions/AppError';

// Perangkat IoT mengirim header `x-device-key`. Dilewati bila DEVICE_API_KEY kosong.
export const requireDeviceKey: RequestHandler = (req, _res, next) => {
  if (env.deviceApiKey && req.header('x-device-key') !== env.deviceApiKey) {
    throw new AppError('Perangkat tidak diizinkan', {
      statusCode: 401,
      code: 'DEVICE_UNAUTHORIZED',
    });
  }

  next();
};
