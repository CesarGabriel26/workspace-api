import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { sanitizeUser } from '../../../utils/user-serializer.util';

export default class MeController {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      res.status(200).json({
        valid: true,
        sessionId: req.auth!.sessionId,
        user: sanitizeUser(req.auth!.user),
      });
    } catch (error) {
      next(error);
    }
  }
}
