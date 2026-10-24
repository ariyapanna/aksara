import type { Request, Response } from 'express';
import { loansService } from '../loans/loans.services';
import { studentsService } from './students.services';

class StudentsController {
  // GET /students/:nim  (nim = isi QR code mahasiswa)
  // Sekaligus mengecek buku yang masih dipinjam dan sisa kuota peminjaman.
  getStudent = async (req: Request, res: Response): Promise<void> => {
    const nim = String(req.params.nim);

    res.json({
      student: await studentsService.getByNim(nim),
      loanStatus: await loansService.getLoanStatus(nim),
    });
  };

  // GET /students/:nim/loans  -> buku yang masih dipinjam
  getActiveLoans = async (req: Request, res: Response): Promise<void> => {
    const nim = String(req.params.nim);

    res.json({
      student: await studentsService.getByNim(nim),
      loans: await loansService.listActiveLoans(nim),
    });
  };
}

export const studentsController = new StudentsController();
