import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeChannelSettings } from '../channel.helpers';
import { UpdateChannelDTO } from './updateChannelUseCaseDTO';

export default class UpdateChannelUseCase {
  async execute(channelId: string, dto: UpdateChannelDTO) {
    const repo = getRepository(Channel);
    const channel = await repo.findById(channelId);
    if (!channel) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }

    const patch: Partial<Channel> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;
    if (dto.settings !== undefined) {
      const nextSettings = { ...(channel.settings || {}), ...dto.settings };
      if (channel.settings?.embedSecret && !('embedSecret' in dto.settings)) {
        nextSettings.embedSecret = channel.settings.embedSecret;
      }
      patch.settings = nextSettings;
    }

    const [updated] = await repo.update({ id: channelId }, patch);
    const target = updated || channel;
    return {
      ...target,
      settings: sanitizeChannelSettings(target.settings),
    };
  }
}
