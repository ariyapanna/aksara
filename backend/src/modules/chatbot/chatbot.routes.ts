import { Router } from 'express';
import { chatbotController } from './chatbot.controller';

const router = Router();

router.post('/search', chatbotController.search);
router.post('/chat', chatbotController.chat);
router.delete('/sessions/:sessionId', chatbotController.resetSession);

export default router;
