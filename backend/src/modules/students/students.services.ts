import { AppError } from '../../shared/exceptions/AppError';
import { studentsRepository } from './students.repository';
import type { Student } from './students.types';

class StudentsService {
  async getByNim(nim: string): Promise<Student> {
    const student = await studentsRepository.findByNim(nim.trim());

    if (!student) {
      throw new AppError('Mahasiswa tidak ditemukan', {
        statusCode: 404,
        code: 'STUDENT_NOT_FOUND',
      });
    }

    return student;
  }
}

export const studentsService = new StudentsService();
