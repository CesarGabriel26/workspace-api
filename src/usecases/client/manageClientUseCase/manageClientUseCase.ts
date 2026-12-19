import { getDatabase, getRepository } from '@raymondfox/lite-orm';
import {
  Channel,
  Client,
  ClientCompany,
  ClientIdentity,
  Company,
  Message,
  Task,
  Ticket,
  WebchatSession,
} from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { CreateClientDTO, MergeClientsDTO, UpdateClientDTO } from './manageClientUseCaseDTO';

export function normalizeWhatsAppPhone(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\d{10,15}@c\.us$/i.test(trimmed)) return trimmed.toLowerCase();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 10 && digits.length <= 15) {
    return `${digits}@c.us`;
  }
  return trimmed;
}

export default class ManageClientUseCase {
  async get(clientId: string) {
    const client = await getRepository(Client).findOne({
      filters: { id: clientId },
      fields: {
        $include: [
          'id',
          'phone',
          'lid',
          'email',
          'name',
          'pushname',
          'profilePicUrl',
          'avatarStorageKey',
          'nameManuallyUpdated',
          'createdAt',
          'updatedAt',
          'companies.id',
          'companies.code',
          'companies.name',
          'companies.tradeName',
          'identities.id',
          'identities.channelId',
          'identities.identityType',
          'identities.externalId',
          'identities.metadata',
        ],
      },
    });

    if (!client) {
      throw httpError(404, 'Cliente não encontrado.', 'CLIENT_NOT_FOUND');
    }

    return client;
  }

  async create(dto: CreateClientDTO) {
    const phone = normalizeWhatsAppPhone(dto.phone);
    const email = dto.email?.trim().toLowerCase() || null;

    if (!phone && !email && !dto.identity) {
      throw httpError(
        400,
        'Informe ao menos telefone, e-mail ou identidade de canal para cadastrar o cliente.',
        'CLIENT_IDENTIFIER_REQUIRED',
      );
    }

    return getDatabase().transaction(async (_client, tx) => {
      const clientRepo = tx.getRepository(Client);
      const companyRepo = tx.getRepository(Company);
      const linkRepo = tx.getRepository(ClientCompany);
      const identityRepo = tx.getRepository(ClientIdentity);

      if (phone) {
        const existingPhone = await clientRepo.findOne({ filters: { phone } });
        if (existingPhone) {
          throw httpError(409, 'Já existe um cliente cadastrado com este telefone.', 'CLIENT_PHONE_EXISTS');
        }
      }

      if (email) {
        const existingEmail = await clientRepo.findOne({ filters: { email } });
        if (existingEmail) {
          throw httpError(409, 'Já existe um cliente cadastrado com este e-mail.', 'CLIENT_EMAIL_EXISTS');
        }
      }

      if (dto.companyId) {
        const company = await companyRepo.findById(dto.companyId);
        if (!company || !company.isActive) {
          throw httpError(400, 'Empresa inválida ou inativa.', 'INVALID_COMPANY');
        }
      }

      const created = await clientRepo.insert({
        phone,
        email,
        name: dto.name.trim(),
        pushname: '',
        profilePicUrl: '',
        nameManuallyUpdated: true,
      });

      if (dto.companyId) {
        await linkRepo.insert({
          clientId: created.id,
          companyId: dto.companyId,
          isPrimary: true,
          roleLabel: dto.roleLabel?.trim() || null,
        });
      }

      if (dto.identity) {
        const channel = await tx.getRepository(Channel).findById(dto.identity.channelId);
        if (!channel) {
          throw httpError(400, 'Canal da identidade não encontrado.', 'INVALID_CHANNEL');
        }
        await identityRepo.insert({
          clientId: created.id,
          channelId: channel.id,
          identityType: dto.identity.identityType,
          externalId: dto.identity.externalId.trim(),
          metadata: dto.identity.metadata || {},
        });
      }

      return created;
    });
  }

  async update(clientId: string, dto: UpdateClientDTO) {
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

  async merge(sourceClientId: string, dto: MergeClientsDTO) {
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

      // Garante que não há conflito de ticket ativo no mesmo canal entre origem e destino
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

      // Move vínculos de empresas evitando duplicidade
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

      // Move identidades, tickets, mensagens, tarefas e sessões webchat
      await identityRepo.update({ clientId: source.id }, { clientId: target.id });
      await ticketRepo.update({ clientId: source.id }, { clientId: target.id });
      await messageRepo.update({ clientId: source.id }, { clientId: target.id });
      await taskRepo.update({ clientId: source.id }, { clientId: target.id });
      await webchatRepo.update({ clientId: source.id }, { clientId: target.id });

      // Transfere campos ausentes (phone, lid, email, avatar) para o destino antes de deletar a origem
      const patchTarget: Partial<Client> = {};
      if (!target.phone && source.phone) patchTarget.phone = source.phone;
      if (!target.lid && source.lid) patchTarget.lid = source.lid;
      if (!target.email && source.email) patchTarget.email = source.email;
      if (!target.profilePicUrl && source.profilePicUrl) patchTarget.profilePicUrl = source.profilePicUrl;
      if (!target.avatarStorageKey && source.avatarStorageKey) {
        patchTarget.avatarStorageKey = source.avatarStorageKey;
      }

      // Libera constraints únicos da origem antes de atualizar o destino
      await clientRepo.delete({ id: source.id });

      if (Object.keys(patchTarget).length > 0) {
        await clientRepo.update({ id: target.id }, patchTarget);
      }

      return clientRepo.findById(target.id);
    });
  }
}
