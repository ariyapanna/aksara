import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { env } from './config/env';
import { AppError } from './shared/exceptions/AppError';
import { errorHandler } from './shared/middlewares/errorHandler';
import booksRoutes from './modules/books/books.routes';
import chatbotRoutes from './modules/chatbot/chatbot.routes';
import capturesRoutes from './modules/captures/captures.routes';
import { loansRouter, returnsRouter } from './modules/loans/loans.routes';
import otpRoutes from './modules/otp/otp.routes';
import photosRoutes from './modules/photos/photos.routes';
import studentsRoutes from './modules/students/students.routes';
import rfidRoutes from './modules/rfid/rfid.routes';

export const app = express();

app.use(cors());
app.use(express.json({ limit: '16kb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Dokumentasi API (OpenAPI 3). Bisa dibuka di Swagger Editor atau diimpor ke Postman.
app.get('/openapi.yaml', (_req, res) => {
  res.type('application/yaml').sendFile(path.resolve(__dirname, '../openapi.yaml'));
});

app.use('/rfid', rfidRoutes);
app.use('/books', booksRoutes);
app.use('/chatbot', chatbotRoutes);
app.use('/students', studentsRoutes);
app.use('/otp', otpRoutes);
app.use('/photos', photosRoutes);
app.use('/captures', capturesRoutes);
app.use('/uploads', express.static(env.uploadDir));
app.use('/loans', loansRouter);
app.use('/returns', returnsRouter);

app.use((_req, _res, next) => {
  next(new AppError('Endpoint tidak ditemukan', { statusCode: 404, code: 'NOT_FOUND' }));
});

app.use(errorHandler);
