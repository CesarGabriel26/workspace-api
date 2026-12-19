import crypto from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { CreateChannelDTO, UpdateChannelDTO } from './manageChannelUseCaseDTO';

function sanitizeSettings(settings: Record<string, unknown> = {}) {
  const copy = { ...settings };
  if ('embedSecret' in copy) {
    copy.hasEmbedSecret = Boolean(copy.embedSecret);
    delete copy.embedSecret;
  }
  return copy;
}

export default class ManageChannelUseCase {
  async get(channelId: string) {
    const channel = await getRepository(Channel).findById(channelId);
    if (!channel) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }
    return {
      ...channel,
      settings: sanitizeSettings(channel.settings),
    };
  }

  async create(dto: CreateChannelDTO) {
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
      settings: sanitizeSettings(created.settings),
      ...(plainEmbedSecret ? { embedSecret: plainEmbedSecret } : {}),
    };
  }

  async update(channelId: string, dto: UpdateChannelDTO) {
    const repo = getRepository(Channel);
    const channel = await repo.findById(channelId);
    if (!channel) {
      throw httpError(404, 'Canal não encontrado.', 'CHANNEL_NOT_FOUND');
    }

    const patch: Partial<Channel> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;
    if (dto.settings !== undefined) {
      // Preserva embedSecret existente caso não seja rotacionado pelo endpoint dedicado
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
      settings: sanitizeSettings(target.settings),
    };
  }

  async rotateWebchatSecret(channelId: string) {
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
