import { getRepository } from '@raymondfox/lite-orm';
import { Client } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class GetClientUseCase {
  async execute(clientId: string) {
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
}
