import { randomUUID } from 'node:crypto';
import { CAPTURE_TIMEOUT_MS } from '../../config/constants';
import { eventBus } from '../../infrastructure/events/eventBus';
import { AppError } from '../../shared/exceptions/AppError';
import { photosService } from '../photos/photos.services';

interface PendingCapture {
  resolve: (photoPath: string) => void;
  reject: (error: AppError) => void;
  timer: NodeJS.Timeout;
}

// Foto diambil oleh webcam di Raspberry Pi: app meminta, Pi memotret lalu mengunggah.
class CapturesService {
  private pending = new Map<string, PendingCapture>();

  // Dipanggil app. Menunggu sampai Pi mengunggah foto (atau timeout).
  request(): Promise<{ photoPath: string }> {
    const captureId = randomUUID();

    const result = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(captureId);
        reject(
          new AppError('Kamera tidak merespons. Pastikan perangkat Raspberry Pi menyala.', {
            statusCode: 504,
            code: 'CAPTURE_TIMEOUT',
          }),
        );
      }, CAPTURE_TIMEOUT_MS);

      this.pending.set(captureId, { resolve, reject, timer });
    });

    eventBus.publish('capture_requested', { captureId });

    return result.then(photoPath => ({ photoPath }));
  }

  // Dipanggil Raspberry Pi dengan hasil foto.
  async fulfil(captureId: string, data: Buffer): Promise<{ photoPath: string }> {
    const entry = this.pending.get(captureId);

    if (!entry) {
      throw new AppError('Permintaan foto tidak ditemukan atau sudah kedaluwarsa', {
        statusCode: 404,
        code: 'CAPTURE_NOT_FOUND',
      });
    }

    const { photoPath } = await photosService.save(data, { captured: true });

    clearTimeout(entry.timer);
    this.pending.delete(captureId);
    entry.resolve(photoPath);

    return { photoPath };
  }
}

export const capturesService = new CapturesService();
