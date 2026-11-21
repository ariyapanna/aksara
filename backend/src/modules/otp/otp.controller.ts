import type { Request, Response } from 'express';
import { OTP_LENGTH } from '../../config/constants';
import { badRequest, requireString } from '../../shared/validation';
import { otpService } from './otp.services';

const CODE = new RegExp(`^\\d{${OTP_LENGTH}}$`);

class OtpController {
  // POST /otp/send  { nim }
  send = async (req: Request, res: Response): Promise<void> => {
    res.json(await otpService.send(requireString(req.body?.nim, 'nim')));
  };

  // POST /otp/verify  { nim, code }
  verify = async (req: Request, res: Response): Promise<void> => {
    const code = requireString(req.body?.code, 'code');
    if (!CODE.test(code)) throw badRequest(`code harus ${OTP_LENGTH} digit angka`);

    res.json(await otpService.verify(requireString(req.body?.nim, 'nim'), code));
  };
}

export const otpController = new OtpController();
