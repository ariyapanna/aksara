import type { PoolClient } from 'pg';
import { postgres } from '../../infrastructure/database/postgres';
import type { Student } from './students.types';

export const studentsRepository = {
  async findByNim(
    nim: string,
    db: Pick<PoolClient, 'query'> = postgres,
  ): Promise<Student | undefined> {
    const { rows } = await db.query(
      `SELECT id, nim, name, email FROM students WHERE nim = $1`,
      [nim],
    );

    return rows[0];
  },
};
