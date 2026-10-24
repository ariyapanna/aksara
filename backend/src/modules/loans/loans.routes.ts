import { Router } from 'express';
import { loansController } from './loans.controller';

export const loansRouter = Router();
loansRouter.post('/', loansController.borrow);

export const returnsRouter = Router();
returnsRouter.post('/check', loansController.checkReturn);
returnsRouter.post('/', loansController.returnBooks);
