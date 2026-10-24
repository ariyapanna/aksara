import type { Request, Response } from 'express';
import { eventBus } from '../../infrastructure/events/eventBus';
import { AppError } from '../../shared/exceptions/AppError';
import { rfidService } from './rfid.services';
import type { RfidEventRequest } from './rfid.types';

class RfidController {
  // GET /rfid/books/active
  getActiveBooks = (_req: Request, res: Response): void => {
    res.json({ books: rfidService.getActiveBooks() });
  };

  // GET /rfid/events/stream
  streamEvents = (req: Request, res: Response): void => {
    eventBus.connect(req, res, {
      type: 'snapshot',
      data: { books: rfidService.getActiveBooks() },
    });
  };

  // POST /rfid/events
  receiveEvent = async (req: Request, res: Response): Promise<void> => {
    const body = req.body ?? {};

    // `type` diterima sebagai alias dari `eventType`.
    const eventType = body.eventType ?? body.type;

    if (
      typeof body.eventId !== 'string' || body.eventId === '' ||
      typeof body.readerId !== 'string' || body.readerId === '' ||
      typeof body.uid !== 'string' || !/^[0-9a-fA-F]+$/.test(body.uid) ||
      !['TAG_DETECTED', 'TAG_REMOVED'].includes(eventType)
    ) {
      throw new AppError('Payload event RFID tidak valid', {
        statusCode: 400,
        code: 'INVALID_RFID_EVENT',
      });
    }

    const event: RfidEventRequest = {
      eventId: body.eventId,
      readerId: body.readerId,
      uid: body.uid,
      eventType,
      timestamp: typeof body.timestamp === 'string' ? body.timestamp : undefined,
    };

    res.json(await rfidService.handleEvent(event));
  };
}

export const rfidController = new RfidController();
