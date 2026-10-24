import { Router } from 'express';
import { requireDeviceKey } from '../../shared/middlewares/deviceAuth';
import { rfidController } from './rfid.controller';

const router = Router();

router.get('/books/active', rfidController.getActiveBooks);
router.get('/events/stream', rfidController.streamEvents);
router.post('/events', requireDeviceKey, rfidController.receiveEvent);

export default router;
