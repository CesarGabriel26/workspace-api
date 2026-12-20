import crypto from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class RotateWebchatSecretUseCase {
  async execute(channelId: string) {
    const repo = getRepository(Channel);
    const channel = await repo.findById(channelId);
    if (!channel) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }
    if (channel.type !== 'webchat') {
      throw httpError(400, 'Rotação de segredo é aplicável apenas a canais Webchat.', 'NOT_WEBCHAT_CHANNEL');
    }

    const embedSecret = crypto.randomBytes(24).toString('hex');
    const embedKey =
      (channel.settings?.embedKey as string) || `wch_${channel.key}_${crypto.randomBytes(4).toString('hex')}`;

    await repo.update(
      { id: channelId },
      {
        settings: {
          ...(channel.settings || {}),
          embedKey,
          embedSecret,
        },
      },
    );

    return {
      channelId: channel.id,
      embedKey,
      embedSecret,
    };
  }
}
