import { Router } from 'express';
import { requireDeviceKey } from '../../shared/middlewares/deviceAuth';
import { booksController } from './books.controller';

const router = Router();

router.get('/', booksController.list);
router.get('/:id', booksController.get);
// Operasi tulis memakai header x-device-key (sama seperti endpoint perangkat).
router.post('/', requireDeviceKey, booksController.create);
router.patch('/:id', requireDeviceKey, booksController.update);
router.delete('/:id', requireDeviceKey, booksController.remove);

export default router;
