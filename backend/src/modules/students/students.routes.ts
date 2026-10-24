import { Router } from 'express';
import { studentsController } from './students.controller';

const router = Router();

router.get('/:nim', studentsController.getStudent);
router.get('/:nim/loans', studentsController.getActiveLoans);

export default router;
