import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Client, Message, Ticket } from '../../../entities';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';
import { resolveBotTemplate, TicketActor } from '../ticket.helpers';
import { CloseTicketDTO } from './closeTicketUseCaseDTO';

const DEFAULT_CLOSURE_MESSAGE =
  'Seu atendimento foi encerrado por {{atendente}}. Caso precise de algo mais, basta nos enviar uma nova mensagem!';

export default class CloseTicketUseCase {
  async execute(ticketId: string, dto: CloseTicketDTO, actor: TicketActor) {
    const ticketRepo = getRepository(Ticket);
    const messageRepo = getRepository(Message);

    const ticket = await ticketRepo.findById(ticketId);
    if (!ticket) throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    if (ticket.status === 'Encerrado') {
      throw httpError(400, 'Este atendimento já está encerrado.', 'ALREADY_CLOSED');
    }

    const now = new Date();
    const [updated] = await ticketRepo.update(
      { id: ticket.id },
      {
        status: 'Encerrado',
        closedById: actor.userId,
        closedByName: actor.username,
        closedAt: now,
        closeReason: dto.closeReason.trim(),
        closeActivity: dto.closeActivity.trim(),
        resolutionStatus: dto.resolutionStatus,
        obs: dto.obs?.trim() || null,
        isHibernated: false,
        unreadCount: 0,
      },
    );

    const systemMessage = await messageRepo.insert({
      ticketId: ticket.id,
      channelId: ticket.channelId,
      clientId: ticket.clientId,
      senderUserId: actor.userId,
      body: `Atendimento encerrado por ${actor.username} (${dto.closeReason.trim()} - ${dto.closeActivity.trim()}).`,
      type: 'system',
      direction: 'system',
      visibility: 'public',
      timestamp: now,
      status: 'sent',
      delivered: true,
      read: true,
      metadata: {
        event: 'ticket-closed',
        resolutionStatus: dto.resolutionStatus,
      },
    });

    if (dto.sendClosureMessage !== false) {
      const [channel, client] = await Promise.all([
        getRepository(Channel).findById(ticket.channelId),
        getRepository(Client).findById(ticket.clientId),
      ]);

      if (channel && client) {
        const template = await resolveBotTemplate(channel.id, 'closure');
        if (!template || template.isEnabled) {
          const rawContent = template?.content || DEFAULT_CLOSURE_MESSAGE;
          const body = rawContent
            .replace(/\{\{\s*atendente\s*(?:\|[^}]*)?\}\}/gi, actor.username)
            .replace(/\{\{\s*nome\s*(?:\|[^}]*)?\}\}/gi, client.name || client.pushname || 'Cliente');

          const farewellMsg = await messageRepo.insert({
            ticketId: ticket.id,
            channelId: channel.id,
            clientId: client.id,
            senderUserId: actor.userId,
            body,
            type: 'text',
            direction: 'outbound',
            visibility: 'public',
            timestamp: new Date(),
            status: 'sent',
            delivered: false,
            read: false,
            botMessageKey: 'closure',
            metadata: {},
          });

          try {
            const dispatched = await channelDispatcher.sendMessage({
              channel,
              ticket: updated || ticket,
              client,
              message: farewellMsg,
            });
            if (dispatched.providerMessageId) {
              await messageRepo.update(
                { id: farewellMsg.id },
                {
                  providerMessageId: dispatched.providerMessageId,
                  waMessageId: channel.type === 'whatsapp' ? dispatched.providerMessageId : null,
                },
              );
            }
          } catch {
            // Falha na despedida não deve impedir o encerramento do ticket
          }
        }
      }
    }

    const result = updated || ticket;
    socketEmitter.emitToTickets('ticket:closed', {
      ticketId: result.id,
      ticket: result,
      closedById: actor.userId,
      closedByName: actor.username,
      closedAt: now.toISOString(),
      systemMessage,
    });

    return result;
  }
}
