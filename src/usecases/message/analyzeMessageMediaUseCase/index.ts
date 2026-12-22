import { NextFunction, Response } from 'express';
import { getRepository } from '@raymondfox/lite-orm';
import { Readable } from 'stream';
import { Message } from '../../../entities';
import { env } from '../../../config/env';
import { getObjectData } from '../../../infra/storage';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import {
  analyzeImageBuffer,
  transcribeAudioBuffer,
} from '../../../services/ai/media-intelligence.service';
import { socketEmitter } from '../../../services/realtime/socket-emitter.service';
import { httpError } from '../../../utils/http-error.util';

async function readStreamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === 'function') {
    return Buffer.from(await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray());
  }
  if (typeof (body as Readable).on === 'function') {
    const chunks: Buffer[] = [];
    for await (const chunk of body as Readable) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  return Buffer.alloc(0);
}

import GetMessageMediaUseCase from '../getMessageMediaUseCase/getMessageMediaUseCase';

async function loadMessageBinary(msg: Message): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
  if (msg.mediaStorageKey && env.storage.enabled) {
    const s3Obj = await getObjectData(msg.mediaStorageKey);
    const buffer = await readStreamToBuffer(s3Obj.Body);
    return {
      buffer,
      mimeType: msg.mimeType || s3Obj.ContentType || 'application/octet-stream',
      fileName: msg.fileName || `media-${msg.id}`,
    };
  }
  if (msg.hasMedia) {
    try {
      const mediaResult = await new GetMessageMediaUseCase().execute(msg.id);
      if (mediaResult.mode === 'stream') {
        const buffer = await readStreamToBuffer(mediaResult.s3Object.Body);
        return {
          buffer,
          mimeType: msg.mimeType || mediaResult.s3Object.ContentType || 'application/octet-stream',
          fileName: msg.fileName || `media-${msg.id}`,
        };
      }
    } catch {
      // Fallback para fileLink abaixo
    }
  }
  if (msg.fileLink && /^https?:\/\//i.test(msg.fileLink)) {
    const res = await fetch(msg.fileLink);
    if (!res.ok) throw httpError(404, 'Mídia da mensagem não disponível para download.', 'MEDIA_UNAVAILABLE');
    const buffer = Buffer.from(await res.arrayBuffer());
    return {
      buffer,
      mimeType: msg.mimeType || res.headers.get('content-type') || 'application/octet-stream',
      fileName: msg.fileName || `media-${msg.id}`,
    };
  }
  throw httpError(404, 'Arquivo de mídia desta mensagem não encontrado no armazenamento.', 'MEDIA_NOT_FOUND');
}

const analyzeMessageMediaController = {
  async transcribe(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const messageId = String(req.params.messageId);
    const repo = getRepository(Message);
    try {
      const msg = await repo.findById(messageId);
      if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
      const type = (msg.type || '').toLowerCase();
      if (type !== 'audio' && type !== 'ptt') {
        throw httpError(400, 'Somente mensagens de áudio podem ser transcritas.', 'NOT_AUDIO_MESSAGE');
      }

      if (msg.transcription?.trim() && req.body?.force !== true) {
        res.json({ messageId: msg.id, transcription: msg.transcription });
        return;
      }

      await repo.update({ id: msg.id }, { transcriptionLoading: true });
      const { buffer, mimeType, fileName } = await loadMessageBinary(msg);
      const result = await transcribeAudioBuffer(buffer, fileName, mimeType, {
        language: 'pt',
        trimSilence: false,
      });

      const transcription = result.text || '(Nenhuma fala detectada no áudio)';
      await repo.update({ id: msg.id }, { transcription, transcriptionLoading: false });

      socketEmitter.emitToTickets('message:updated', {
        id: msg.id,
        ticketId: msg.ticketId,
        transcription,
        transcriptionLoading: false,
      });

      res.json({ messageId: msg.id, transcription });
    } catch (err) {
      await repo.update({ id: messageId }, { transcriptionLoading: false }).catch(() => undefined);
      next(err);
    }
  },

  async analyzeImage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const messageId = String(req.params.messageId);
    const repo = getRepository(Message);
    try {
      const msg = await repo.findById(messageId);
      if (!msg) throw httpError(404, 'Mensagem não encontrada.', 'MESSAGE_NOT_FOUND');
      const type = (msg.type || '').toLowerCase();
      if (type !== 'image') {
        throw httpError(400, 'Somente mensagens de imagem podem ser analisadas.', 'NOT_IMAGE_MESSAGE');
      }

      if (msg.imageAnalysis?.trim() && req.body?.force !== true) {
        res.json({ messageId: msg.id, imageAnalysis: msg.imageAnalysis });
        return;
      }

      await repo.update({ id: msg.id }, { imageAnalysisLoading: true });
      const { buffer, mimeType } = await loadMessageBinary(msg);
      const analysis = await analyzeImageBuffer(buffer, mimeType, msg.body || '');

      await repo.update({ id: msg.id }, { imageAnalysis: analysis, imageAnalysisLoading: false });

      socketEmitter.emitToTickets('message:updated', {
        id: msg.id,
        ticketId: msg.ticketId,
        imageAnalysis: analysis,
        imageAnalysisLoading: false,
      });

      res.json({ messageId: msg.id, imageAnalysis: analysis });
    } catch (err) {
      await repo.update({ id: messageId }, { imageAnalysisLoading: false }).catch(() => undefined);
      next(err);
    }
  },
};

export default analyzeMessageMediaController;
