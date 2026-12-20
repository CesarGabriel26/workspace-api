import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeChannelSettings } from '../channel.helpers';

export default class GetChannelUseCase {
  async execute(channelId: string) {
    const channel = await getRepository(Channel).findById(channelId);
    if (!channel) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }
    return {
      ...channel,
      settings: sanitizeChannelSettings(channel.settings),
    };
  }
}
