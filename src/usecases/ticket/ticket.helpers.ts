import { getRepository } from '@raymondfox/lite-orm';
import { BotMessage } from '../../entities';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';

export const ACTIVE_TICKET_STATUSES = ['Aguardando', 'Atendendo'];

export interface TicketActor {
  userId: string;
  username: string;
  department: string;
  departmentId?: string | null;
}

export function ticketActorFromReq(req: AuthenticatedRequest): TicketActor {
  const auth = req.auth!;
  return {
    userId: auth.userId,
    username: auth.username,
    department: auth.department,
    departmentId: auth.user.departmentId ?? null,
  };
}

export async function resolveBotTemplate(channelId: string, key: string): Promise<BotMessage | null> {
  const repo = getRepository(BotMessage);
  const channelSpecific = await repo.findOne({ filters: { channelId, key } });
  if (channelSpecific) return channelSpecific;
  return repo.findOne({ filters: { channelId: null, key } });
}
