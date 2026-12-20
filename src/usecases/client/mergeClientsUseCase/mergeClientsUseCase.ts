import { getDatabase } from '@raymondfox/lite-orm';
import {
  Client,
  ClientCompany,
  ClientIdentity,
  Message,
  Task,
  Ticket,
  WebchatSession,
} from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { MergeClientsDTO } from './mergeClientsUseCaseDTO';

export default class MergeClientsUseCase {
  async execute(sourceClientId: string, dto: MergeClientsDTO) {
    if (sourceClientId === dto.targetClientId) {
      throw httpError(400, 'Origem e destino da mesclagem devem ser diferentes.', 'INVALID_MERGE');
    }

    return getDatabase().transaction(async (_pgClient, tx) => {
      const clientRepo = tx.getRepository(Client);
      const identityRepo = tx.getRepository(ClientIdentity);
      const linkRepo = tx.getRepository(ClientCompany);
      const ticketRepo = tx.getRepository(Ticket);
      const messageRepo = tx.getRepository(Message);
      const taskRepo = tx.getRepository(Task);
      const webchatRepo = tx.getRepository(WebchatSession);

      const [source, target] = await Promise.all([
        clientRepo.findById(sourceClientId),
        clientRepo.findById(dto.targetClientId),
      ]);

      if (!source || !target) {
        throw httpError(404, 'Cliente de origem ou destino não encontrado.', 'CLIENT_NOT_FOUND');
      }

      const [sourceOpen, targetOpen] = await Promise.all([
        ticketRepo.find({ filters: { clientId: source.id, status: { $in: ['Aguardando', 'Atendendo'] } } }),
        ticketRepo.find({ filters: { clientId: target.id, status: { $in: ['Aguardando', 'Atendendo'] } } }),
      ]);

      const targetChannels = new Set(targetOpen.map((t) => t.channelId));
      const conflicting = sourceOpen.find((t) => targetChannels.has(t.channelId));
      if (conflicting) {
        throw httpError(
          409,
          'Ambos os clientes possuem um atendimento ativo no mesmo canal. Encerre um deles antes de unificar.',
          'ACTIVE_TICKET_CONFLICT',
        );
      }

      const [sourceLinks, targetLinks] = await Promise.all([
        linkRepo.find({ filters: { clientId: source.id } }),
        linkRepo.find({ filters: { clientId: target.id } }),
      ]);
      const targetCompanyIds = new Set(targetLinks.map((l) => l.companyId));
      const targetHasPrimary = targetLinks.some((l) => l.isPrimary);

      for (const link of sourceLinks) {
        if (targetCompanyIds.has(link.companyId)) {
          await linkRepo.delete({ id: link.id });
        } else {
          await linkRepo.update(
            { id: link.id },
            { clientId: target.id, isPrimary: targetHasPrimary ? false : link.isPrimary },
          );
        }
      }

      await identityRepo.update({ clientId: source.id }, { clientId: target.id });
      await ticketRepo.update({ clientId: source.id }, { clientId: target.id });
      await messageRepo.update({ clientId: source.id }, { clientId: target.id });
      await taskRepo.update({ clientId: source.id }, { clientId: target.id });
      await webchatRepo.update({ clientId: source.id }, { clientId: target.id });

      const patchTarget: Partial<Client> = {};
      if (!target.phone && source.phone) patchTarget.phone = source.phone;
      if (!target.lid && source.lid) patchTarget.lid = source.lid;
      if (!target.email && source.email) patchTarget.email = source.email;
      if (!target.profilePicUrl && source.profilePicUrl) patchTarget.profilePicUrl = source.profilePicUrl;
      if (!target.avatarStorageKey && source.avatarStorageKey) {
        patchTarget.avatarStorageKey = source.avatarStorageKey;
      }

      await clientRepo.delete({ id: source.id });

      if (Object.keys(patchTarget).length > 0) {
        await clientRepo.update({ id: target.id }, patchTarget);
      }

      return clientRepo.findById(target.id);
    });
  }
}
