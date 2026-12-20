import { getDatabase } from '@raymondfox/lite-orm';
import {
  Channel,
  Client,
  ClientCompany,
  ClientIdentity,
  Company,
} from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { normalizeWhatsAppPhone } from '../client.helpers';
import { CreateClientDTO } from './createClientUseCaseDTO';

export default class CreateClientUseCase {
  async execute(dto: CreateClientDTO) {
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
}
