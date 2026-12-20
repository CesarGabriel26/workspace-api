import { getRepository } from '@raymondfox/lite-orm';
import { InternalMessage } from '../../../entities';
import { getObjectData } from '../../../infra/storage';
import { httpError } from '../../../utils/http-error.util';
import { assertInternalChatAccess, InternalChatActor } from '../internalChat.helpers';

export default class GetInternalMessageMediaUseCase {
  async execute(actor: InternalChatActor, messageId: string) {
    const msg = await getRepository(InternalMessage).findById(messageId);
    if (!msg || !msg.mediaStorageKey) {
      throw httpError(404, 'Mídia não encontrada.', 'MEDIA_NOT_FOUND');
    }
    await assertInternalChatAccess(actor, msg.chatId);

    const data = await getObjectData(msg.mediaStorageKey);
    const bytes = data.Body ? await data.Body.transformToByteArray() : new Uint8Array();
    return {
      buffer: Buffer.from(bytes),
      contentType: data.ContentType || 'application/octet-stream',
      fileName: msg.fileName || 'arquivo',
    };
  }
}
