import { getRepository } from '@raymondfox/lite-orm';
import { Channel, Message } from '../../../entities';
import { env } from '../../../config/env';
import { getObjectData, getObjectPresignedUrl, uploadObject } from '../../../infra/storage';
import { channelDispatcher } from '../../../services/channels/channel-dispatcher.service';
import { httpError } from '../../../utils/http-error.util';
import { buildMediaStorageKey } from '../../../utils/media.util';

export default class GetMessageMediaUseCase {
  async execute(messageId: string, rangeHeader?: string, presignedOnly = false) {
    const messageRepo = getRepository(Message);
    const message = await messageRepo.findById(messageId);
    if (!message || !message.hasMedia) {
      throw httpError(404, 'Mídia da mensagem não encontrada.', 'MEDIA_NOT_FOUND');
    }

    let storageKey = message.mediaStorageKey || null;

    // Backfill sob demanda via adaptador do canal (ex: mídia legada do WhatsApp ainda não salva no S3)
    if (!storageKey && (message.providerMessageId || message.waMessageId)) {
      const channel = await getRepository(Channel).findById(message.channelId);
      if (channel) {
        const downloaded = await channelDispatcher.downloadMedia(
          channel.type,
          channel.id,
          (message.providerMessageId || message.waMessageId)!,
        );
        if (downloaded && env.storage.enabled) {
          storageKey = buildMediaStorageKey({
            channelId: channel.id,
            ticketId: message.ticketId,
            fileName: message.fileName || `media-${message.id}`,
          });
          await uploadObject({
            key: storageKey,
            body: downloaded.buffer,
            contentType: downloaded.mimeType || message.mimeType || 'application/octet-stream',
          });
          await messageRepo.update({ id: message.id }, { mediaStorageKey: storageKey });
        }
      }
    }

    if (!storageKey) {
      throw httpError(404, 'Arquivo de mídia indisponível no armazenamento.', 'STORAGE_OBJECT_NOT_FOUND');
    }

    if (presignedOnly) {
      const url = await getObjectPresignedUrl(storageKey, 3600);
      return { mode: 'presigned' as const, url };
    }

    const s3Object = await getObjectData(storageKey, rangeHeader);
    return {
      mode: 'stream' as const,
      message,
      s3Object,
    };
  }
}
