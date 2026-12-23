import { getPool, getRepository } from '@raymondfox/lite-orm';
import { Message, Ticket } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { ListTicketMessagesUseCaseDTO } from './listTicketMessagesUseCaseDTO';

export default class ListTicketMessagesUseCase {
  async execute(dto: ListTicketMessagesUseCaseDTO) {
    const ticket = await getRepository(Ticket).findById(dto.ticketId);
    if (!ticket) {
      throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    }

    const messageRepo = getRepository(Message);
    const baseFilters: Record<string, unknown> = { ticketId: ticket.id };
    if (!dto.includeInternal) {
      baseFilters.visibility = 'public';
    }

    // Modo cursor (scroll infinito estilo legado: ?limit=40&before=<messageId ou ISO>)
    if (dto.before || dto.limit) {
      const limit = dto.limit || dto.pageSize || 40;
      const filters: Record<string, unknown> = { ...baseFilters };

      if (dto.before) {
        const isUuid = /^[0-9a-f-]{36}$/i.test(dto.before);
        if (isUuid) {
          const refMsg = await messageRepo.findById(dto.before);
          if (refMsg) {
            filters.timestamp = { $lt: refMsg.timestamp };
          }
        } else {
          const parsed = new Date(dto.before);
          if (!Number.isNaN(parsed.getTime())) {
            filters.timestamp = { $lt: parsed };
          }
        }
      }

      const [totalMessages, batch] = await Promise.all([
        messageRepo.count(baseFilters),
        messageRepo.find({
          filters,
          sort: { timestamp: 'desc' },
          limit: limit + 1,
        }),
      ]);

      const hasMore = batch.length > limit;
      const sliced = (hasMore ? batch.slice(0, limit) : batch).reverse();
      const hydrated = await this.hydrateMessages(sliced);

      return {
        items: hydrated,
        messagesPagination: {
          totalMessages,
          hasMore,
          oldestMessageId: hydrated[0]?.id ?? null,
        },
      };
    }

    const result = await messageRepo.paginate({
      page: dto.page,
      pageSize: dto.pageSize,
      filters: baseFilters,
      sort: { timestamp: 'asc' },
    });

    return {
      ...result,
      items: await this.hydrateMessages(result.items),
    };
  }

  private async hydrateMessages(messages: Message[]) {
    const replyIds = Array.from(
      new Set(messages.map((m) => m.replyToMessageId).filter((id): id is string => Boolean(id))),
    );
    const senderIds = Array.from(
      new Set(messages.map((m) => m.senderUserId).filter((id): id is string => Boolean(id))),
    );

    if (!replyIds.length && !senderIds.length) {
      return messages;
    }

    const db = getPool();
    const [replyRes, userRes] = await Promise.all([
      replyIds.length
        ? db.query<{
            id: string;
            body: string;
            type: string;
            direction: string;
            deleted: boolean;
            file_name: string | null;
            timestamp: Date;
          }>(
            `SELECT id, body, type, direction, deleted, file_name, timestamp
             FROM messages
             WHERE id = ANY($1::uuid[])`,
            [replyIds],
          )
        : Promise.resolve({ rows: [] }),
      senderIds.length
        ? db.query<{ id: string; username: string }>(
            `SELECT id, username FROM users WHERE id = ANY($1::uuid[])`,
            [senderIds],
          )
        : Promise.resolve({ rows: [] }),
    ]);

    const replyById = new Map(
      replyRes.rows.map((row) => [
        row.id,
        {
          id: row.id,
          body: row.body,
          type: row.type,
          direction: row.direction,
          deleted: row.deleted,
          fileName: row.file_name,
          timestamp: row.timestamp,
        },
      ]),
    );

    const userById = new Map(
      userRes.rows.map((row) => [row.id, { id: row.id, username: row.username }]),
    );

    return messages.map((msg) => ({
      ...msg,
      replyToMessage: msg.replyToMessageId ? replyById.get(msg.replyToMessageId) ?? null : null,
      senderUser: msg.senderUserId ? userById.get(msg.senderUserId) ?? null : null,
    }));
  }
}
