import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import TicketLifecycleUseCase from './ticketLifecycleUseCase';
import {
  AcceptTicketDTO,
  CloseTicketDTO,
  CreateTaskFromTicketDTO,
  FindOrOpenTicketDTO,
  HibernateTicketDTO,
  ListClosedTicketsDTO,
  MarkUnreadTicketDTO,
  TransferTicketDTO,
  UpdateTicketCompanyDTO,
} from './ticketLifecycleUseCaseDTO';

function actorFromReq(req: AuthenticatedRequest) {
  const auth = req.auth!;
  return {
    userId: auth.userId,
    username: auth.username,
    department: auth.department,
    departmentId: auth.user.departmentId ?? null,
  };
}

export default class TicketLifecycleController {
  async findOrOpen(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().findOrOpen(
        req.body as FindOrOpenTicketDTO,
        actorFromReq(req),
      );
      res.status(result.action === 'created' ? 201 : 200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async accept(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().accept(
        String(req.params.ticketId),
        req.body as AcceptTicketDTO,
        actorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async close(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().close(
        String(req.params.ticketId),
        req.body as CloseTicketDTO,
        actorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async reopen(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().reopen(
        String(req.params.ticketId),
        actorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async transfer(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().transfer(
        String(req.params.ticketId),
        req.body as TransferTicketDTO,
        actorFromReq(req),
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async hibernate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().hibernate(
        String(req.params.ticketId),
        req.body as HibernateTicketDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async markRead(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().markRead(String(req.params.ticketId));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async markUnread(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().markUnread(
        String(req.params.ticketId),
        req.body as MarkUnreadTicketDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async updateCompany(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().updateCompany(
        String(req.params.ticketId),
        req.body as UpdateTicketCompanyDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async listClosed(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().listClosed(
        req.query as unknown as ListClosedTicketsDTO,
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async listClientHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().listClientHistory(
        String(req.params.clientId),
        req.query as unknown as { status?: string; channelId?: string; page: number; pageSize: number },
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async createTask(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await new TicketLifecycleUseCase().createTaskFromTicket(
        String(req.params.ticketId),
        req.body as CreateTaskFromTicketDTO,
        actorFromReq(req),
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  }
}
