import crypto from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeChannelSettings } from '../channel.helpers';
import { CreateChannelDTO } from './createChannelUseCaseDTO';

export default class CreateChannelUseCase {
  async execute(dto: CreateChannelDTO) {
    const repo = getRepository(Channel);
    const key = dto.key.trim().toLowerCase();
    const existing = await repo.findOne({ filters: { key } });
    if (existing) {
      throw httpError(409, 'Já existe um canal com esta chave.', 'CHANNEL_KEY_EXISTS');
    }

    const settings: Record<string, unknown> = { ...(dto.settings || {}) };
    let plainEmbedSecret: string | undefined;

    if (dto.type === 'webchat') {
      settings.embedKey = settings.embedKey || `wch_${key}_${crypto.randomBytes(4).toString('hex')}`;
      plainEmbedSecret = crypto.randomBytes(24).toString('hex');
      settings.embedSecret = plainEmbedSecret;
      settings.allowedOrigins = Array.isArray(settings.allowedOrigins) ? settings.allowedOrigins : [];
      settings.requireSignedIdentity = Boolean(settings.requireSignedIdentity ?? false);
      settings.maxUploadMb = typeof settings.maxUploadMb === 'number' ? settings.maxUploadMb : 15;
    }

    const created = await repo.insert({
      key,
      name: dto.name.trim(),
      type: dto.type,
      isActive: dto.isActive ?? true,
      settings,
    });

    return {
      ...created,
      settings: sanitizeChannelSettings(created.settings),
      ...(plainEmbedSecret ? { embedSecret: plainEmbedSecret } : {}),
    };
  }
}
