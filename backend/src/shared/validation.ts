import { AppError } from './exceptions/AppError';

export function badRequest(message: string): AppError {
  return new AppError(message, { statusCode: 400, code: 'VALIDATION_ERROR' });
}

export function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw badRequest(`${field} wajib diisi`);
  }

  return value.trim();
}

export function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  return requireString(value, field);
}

export function requireStringArray(value: unknown, field: string, max = 50): string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > max ||
    !value.every(item => typeof item === 'string' && item.trim() !== '')
  ) {
    throw badRequest(`${field} harus berupa array string tidak kosong (maks ${max})`);
  }

  return value;
}
