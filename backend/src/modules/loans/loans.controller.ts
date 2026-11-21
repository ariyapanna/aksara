import type { Request, Response } from 'express';
import { optionalString, requireString, requireStringArray } from '../../shared/validation';
import { loansService } from './loans.services';

class LoansController {
  // POST /loans  { nim, uids: string[], photoPath?: string, otpToken?: string }
  borrow = async (req: Request, res: Response): Promise<void> => {
    const nim = requireString(req.body?.nim, 'nim');
    const uids = requireStringArray(req.body?.uids, 'uids');

    res.status(201).json(
      await loansService.borrow(
        nim,
        uids,
        optionalString(req.body?.photoPath, 'photoPath'),
        optionalString(req.body?.otpToken, 'otpToken'),
      ),
    );
  };

  // POST /returns/check  { nim, loanItemIds: string[], photoPath?: string }
  checkReturn = async (req: Request, res: Response): Promise<void> => {
    const nim = requireString(req.body?.nim, 'nim');
    const loanItemIds = requireStringArray(req.body?.loanItemIds, 'loanItemIds');

    res.json(await loansService.checkReturn(nim, loanItemIds));
  };

  // POST /returns  { nim, loanItemIds: string[], photoPath?: string }
  returnBooks = async (req: Request, res: Response): Promise<void> => {
    const nim = requireString(req.body?.nim, 'nim');
    const loanItemIds = requireStringArray(req.body?.loanItemIds, 'loanItemIds');

    res.json(await loansService.returnBooks(
        nim,
        loanItemIds,
        optionalString(req.body?.photoPath, 'photoPath'),
      ),
    );
  };
}

export const loansController = new LoansController();
