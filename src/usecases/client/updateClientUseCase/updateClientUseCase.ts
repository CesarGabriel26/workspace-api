import { getRepository } from '@raymondfox/lite-orm';
import { Client } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { normalizeWhatsAppPhone } from '../client.helpers';
import { UpdateClientDTO } from './updateClientUseCaseDTO';

export default class UpdateClientUseCase {
  async execute(clientId: string, dto: UpdateClientDTO) {
    const repo = getRepository(Client);
    const client = await repo.findById(clientId);
    if (!client) {
      throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');
    }

    const patch: Partial<Client> = {};
    if (dto.name !== undefined) {
      patch.name = dto.name.trim();
      patch.nameManuallyUpdated = true;
    }

    if (dto.phone !== undefined) {
      const normalized = normalizeWhatsAppPhone(dto.phone);
      if (normalized) {
        const conflict = await repo.findOne({ filters: { phone: normalized } });
        if (conflict && conflict.id !== clientId) {
          throw httpError(409, 'Telefone já pertence a outro cliente.', 'CLIENT_PHONE_EXISTS');
        }
      }
      patch.phone = normalized;
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email?.trim().toLowerCase() || null;
      if (normalizedEmail) {
        const conflict = await repo.findOne({ filters: { email: normalizedEmail } });
        if (conflict && conflict.id !== clientId) {
          throw httpError(409, 'E-mail já pertence a outro cliente.', 'CLIENT_EMAIL_EXISTS');
        }
      }
      patch.email = normalizedEmail;
    }

    const [updated] = await repo.update({ id: clientId }, patch);
    return updated || client;
  }
}
