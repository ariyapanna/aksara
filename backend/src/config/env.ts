import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 3000),
  // Kosongkan untuk menonaktifkan autentikasi perangkat (mode development).
  deviceApiKey: process.env.DEVICE_API_KEY ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  loanDurationDays: Number(process.env.LOAN_DURATION_DAYS ?? 7),
};
