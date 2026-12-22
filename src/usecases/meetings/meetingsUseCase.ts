import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { getPool, getRepository } from '@raymondfox/lite-orm';
import { env } from '../../config/env';
import { SystemEntity, User } from '../../entities';
import { deleteObject, getObjectData, uploadObject } from '../../infra/storage';
import {
  TranscriptSegment,
  transcribeAudioBuffer,
} from '../../services/ai/media-intelligence.service';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { httpError } from '../../utils/http-error.util';
import { sanitizeFileName } from '../../utils/media.util';
import { isUuid } from '../releases/systemUseCase';
import { convertMeetingActionItemToEntity, MeetingActor } from './meeting-converters';
import { distillMeetingTranscript, MeetingActionType } from './meeting-distillation.service';

export type MeetingStatus = 'uploading' | 'transcribing' | 'summarizing' | 'ready' | 'failed';
export type { MeetingActionType, MeetingActor };

async function readStreamToBuffer(body: unknown): Promise<Buffer> {
  if (!body) return Buffer.alloc(0);
  if (Buffer.isBuffer(body)) return body;
  if (
    typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray ===
    'function'
  ) {
    return Buffer.from(
      await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray(),
    );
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

export default class MeetingsUseCase {
  async list(viewerUserId: string, filters?: { search?: string; status?: string }) {
    const db = getPool();
    const params: unknown[] = [viewerUserId];
    const where: string[] = [`(m.visibility = 'team' OR m.created_by_id = $1::uuid)`];

    if (filters?.status?.trim()) {
      params.push(filters.status.trim());
      where.push(`m.status = $${params.length}`);
    }
    if (filters?.search?.trim()) {
      params.push(`%${filters.search.trim()}%`);
      where.push(
        `(m.title ILIKE $${params.length} OR m.agenda ILIKE $${params.length} OR m.executive_summary ILIKE $${params.length} OR COALESCE(c.trade_name, c.name, '') ILIKE $${params.length} OR COALESCE(s.name, '') ILIKE $${params.length})`,
      );
    }

    const res = await db.query(
      `SELECT
         m.id,
         m.title,
         m.agenda,
         m.company_id AS "companyId",
         COALESCE(c.trade_name, c.name) AS "companyName",
         m.system_id AS "systemId",
         s.name AS "systemName",
         m.status,
         (m.audio_storage_key IS NOT NULL AND m.audio_storage_key <> '') AS "hasAudio",
         m.audio_file_name AS "audioFileName",
         m.audio_size_bytes::bigint AS "audioSizeBytes",
         m.duration_seconds AS "durationSeconds",
         m.delete_audio_after_processing AS "deleteAudioAfterProcessing",
         m.executive_summary AS "executiveSummary",
         m.filtered_out_count AS "filteredOutCount",
         m.visibility,
         m.created_by_id AS "createdById",
         m.created_by_name AS "createdByName",
         m.error_message AS "errorMessage",
         m.created_at AS "createdAt",
         m.updated_at AS "updatedAt",
         (SELECT COUNT(*)::int FROM meeting_action_items ai WHERE ai.meeting_id = m.id) AS "actionItemsTotal",
         (SELECT COUNT(*)::int FROM meeting_action_items ai WHERE ai.meeting_id = m.id AND ai.status = 'pending') AS "actionItemsPending"
       FROM meetings m
       LEFT JOIN companies c ON c.id = m.company_id
       LEFT JOIN systems s ON s.id = m.system_id
       WHERE ${where.join(' AND ')}
       ORDER BY m.created_at DESC
       LIMIT 100`,
      params,
    );

    return res.rows.map((r) => ({
      ...r,
      audioSizeBytes: Number(r.audioSizeBytes || 0),
    }));
  }

  async getById(id: string, viewerUserId: string) {
    if (!isUuid(id)) throw httpError(404, 'Reunião não encontrada.', 'MEETING_NOT_FOUND');
    const db = getPool();

    const [meetingRes, itemsRes] = await Promise.all([
      db.query(
        `SELECT
           m.id,
           m.title,
           m.agenda,
           m.company_id AS "companyId",
           COALESCE(c.trade_name, c.name) AS "companyName",
           m.system_id AS "systemId",
           s.name AS "systemName",
           m.status,
           (m.audio_storage_key IS NOT NULL AND m.audio_storage_key <> '') AS "hasAudio",
           m.audio_file_name AS "audioFileName",
           m.audio_mime_type AS "audioMimeType",
           m.audio_size_bytes::bigint AS "audioSizeBytes",
           m.duration_seconds AS "durationSeconds",
           m.delete_audio_after_processing AS "deleteAudioAfterProcessing",
           m.transcript_segments AS "transcriptSegments",
           m.transcript_text AS "transcriptText",
           m.executive_summary AS "executiveSummary",
           m.topics,
           m.decisions,
           m.filtered_out_count AS "filteredOutCount",
           m.filtered_out_notes AS "filteredOutNotes",
           m.visibility,
           m.created_by_id AS "createdById",
           m.created_by_name AS "createdByName",
           m.error_message AS "errorMessage",
           m.created_at AS "createdAt",
           m.updated_at AS "updatedAt"
         FROM meetings m
         LEFT JOIN companies c ON c.id = m.company_id
         LEFT JOIN systems s ON s.id = m.system_id
         WHERE m.id = $1::uuid AND (m.visibility = 'team' OR m.created_by_id = $2::uuid)
         LIMIT 1`,
        [id, viewerUserId],
      ),
      db.query(
        `SELECT
           ai.id,
           ai.meeting_id AS "meetingId",
           ai.title,
           ai.description,
           ai.suggested_type AS "suggestedType",
           ai.suggested_owner_id AS "suggestedOwnerId",
           ai.suggested_owner_name AS "suggestedOwnerName",
           ai.suggested_system_id AS "suggestedSystemId",
           s.name AS "suggestedSystemName",
           ai.suggested_due_date AS "suggestedDueDate",
           ai.status,
           ai.converted_entity_type AS "convertedEntityType",
           ai.converted_entity_id AS "convertedEntityId",
           ai.converted_entity_code AS "convertedEntityCode",
           ai.created_at AS "createdAt"
         FROM meeting_action_items ai
         LEFT JOIN systems s ON s.id = ai.suggested_system_id
         WHERE ai.meeting_id = $1::uuid
         ORDER BY ai.created_at ASC`,
        [id],
      ),
    ]);

    const row = meetingRes.rows[0];
    if (!row) throw httpError(404, 'Reunião não encontrada.', 'MEETING_NOT_FOUND');

    return {
      ...row,
      audioSizeBytes: Number(row.audioSizeBytes || 0),
      audioUrl: row.hasAudio ? `/api/meetings/${row.id}/audio` : null,
      actionItems: itemsRes.rows,
    };
  }

  async createFromAudio(
    input: {
      title?: string;
      agenda?: string;
      companyId?: string | null;
      systemId?: string | null;
      durationSeconds?: number;
      deleteAudioAfterProcessing?: boolean;
      visibility?: 'team' | 'private';
    },
    file: Express.Multer.File | undefined,
    actor: MeetingActor,
  ) {
    if (!file || !file.buffer?.length) {
      throw httpError(400, 'Envie ou grave um arquivo de áudio para criar a reunião.', 'AUDIO_REQUIRED');
    }

    const title =
      (input.title || '').trim() ||
      `Reunião ${new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date())}`;

    const meetingId = randomUUID();
    const safeName = sanitizeFileName(file.originalname || `reuniao-${meetingId.slice(0, 8)}.webm`);
    const mimeType = file.mimetype || 'audio/webm';
    const storageKey = `meetings/${meetingId}/${safeName}`;

    if (env.storage.enabled) {
      await uploadObject({
        key: storageKey,
        body: file.buffer,
        contentType: mimeType,
      });
    }

    const db = getPool();
    await db.query(
      `INSERT INTO meetings (
         id, title, agenda, company_id, system_id, status,
         audio_storage_key, audio_file_name, audio_mime_type, audio_size_bytes,
         duration_seconds, delete_audio_after_processing, visibility,
         created_by_id, created_by_name
       )
       VALUES (
         $1::uuid, $2, $3, $4::uuid, $5::uuid, 'transcribing',
         $6, $7, $8, $9,
         $10, $11, $12,
         $13::uuid, $14
       )`,
      [
        meetingId,
        title,
        (input.agenda || '').trim(),
        input.companyId && isUuid(input.companyId) ? input.companyId : null,
        input.systemId && isUuid(input.systemId) ? input.systemId : null,
        env.storage.enabled ? storageKey : null,
        safeName,
        mimeType,
        file.size || file.buffer.length,
        Math.max(0, Math.round(Number(input.durationSeconds) || 0)),
        Boolean(input.deleteAudioAfterProcessing),
        input.visibility === 'private' ? 'private' : 'team',
        actor.userId,
        actor.username,
      ],
    );

    const created = await this.getById(meetingId, actor.userId);
    socketEmitter.emitToTickets('meeting:updated', { meetingId, status: 'transcribing' });

    // Processamento assíncrono em background (não trava a resposta HTTP)
    const bufferCopy = Buffer.from(file.buffer);
    void this.processMeetingPipeline(meetingId, {
      buffer: bufferCopy,
      fileName: safeName,
      mimeType,
    });

    return created;
  }

  async reprocess(id: string, actor: MeetingActor, options?: { agenda?: string; retranscribe?: boolean }) {
    const db = getPool();
    const existing = await this.getById(id, actor.userId);

    if (options?.agenda !== undefined) {
      await db.query(`UPDATE meetings SET agenda = $2, updated_at = NOW() WHERE id = $1::uuid`, [
        id,
        options.agenda.trim(),
      ]);
    }

    const needTranscribe = Boolean(options?.retranscribe) || !existing.transcriptText?.trim();
    const nextStatus: MeetingStatus = needTranscribe ? 'transcribing' : 'summarizing';

    await db.query(
      `UPDATE meetings SET status = $2, error_message = NULL, updated_at = NOW() WHERE id = $1::uuid`,
      [id, nextStatus],
    );
    socketEmitter.emitToTickets('meeting:updated', { meetingId: id, status: nextStatus });

    void this.processMeetingPipeline(id, undefined, !needTranscribe);
    return this.getById(id, actor.userId);
  }

  private async processMeetingPipeline(
    meetingId: string,
    inlineAudio?: { buffer: Buffer; fileName: string; mimeType: string },
    skipTranscription = false,
  ): Promise<void> {
    const db = getPool();
    try {
      const mRes = await db.query<{
        id: string;
        title: string;
        agenda: string;
        companyName: string | null;
        systemId: string | null;
        systemName: string | null;
        audioStorageKey: string | null;
        audioFileName: string | null;
        audioMimeType: string | null;
        durationSeconds: number;
        deleteAudioAfterProcessing: boolean;
        transcriptText: string;
        transcriptSegments: TranscriptSegment[];
      }>(
        `SELECT
           m.id,
           m.title,
           m.agenda,
           COALESCE(c.trade_name, c.name) AS "companyName",
           m.system_id AS "systemId",
           s.name AS "systemName",
           m.audio_storage_key AS "audioStorageKey",
           m.audio_file_name AS "audioFileName",
           m.audio_mime_type AS "audioMimeType",
           m.duration_seconds AS "durationSeconds",
           m.delete_audio_after_processing AS "deleteAudioAfterProcessing",
           m.transcript_text AS "transcriptText",
           m.transcript_segments AS "transcriptSegments"
         FROM meetings m
         LEFT JOIN companies c ON c.id = m.company_id
         LEFT JOIN systems s ON s.id = m.system_id
         WHERE m.id = $1::uuid
         LIMIT 1`,
        [meetingId],
      );
      const meeting = mRes.rows[0];
      if (!meeting) return;

      let transcriptText = meeting.transcriptText || '';
      let segments: TranscriptSegment[] = Array.isArray(meeting.transcriptSegments)
        ? meeting.transcriptSegments
        : [];
      let durationSeconds = meeting.durationSeconds || 0;

      if (!skipTranscription) {
        let audioBuffer = inlineAudio?.buffer;
        let fileName = inlineAudio?.fileName || meeting.audioFileName || 'reuniao.webm';
        let mimeType = inlineAudio?.mimeType || meeting.audioMimeType || 'audio/webm';

        if (!audioBuffer) {
          if (!meeting.audioStorageKey || !env.storage.enabled) {
            throw httpError(
              404,
              'Arquivo de áudio não disponível para transcrição.',
              'AUDIO_MISSING',
            );
          }
          const s3Obj = await getObjectData(meeting.audioStorageKey);
          audioBuffer = await readStreamToBuffer(s3Obj.Body);
        }

        const sttResult = await transcribeAudioBuffer(audioBuffer, fileName, mimeType, {
          language: 'pt',
          prompt: [meeting.title, meeting.agenda, meeting.systemName, meeting.companyName]
            .filter(Boolean)
            .join(' - '),
          trimSilence: true,
        });

        transcriptText = sttResult.text;
        segments = sttResult.segments;
        if (sttResult.durationSeconds > 0) {
          durationSeconds = sttResult.durationSeconds;
        }

        await db.query(
          `UPDATE meetings
           SET status = 'summarizing',
               transcript_text = $2,
               transcript_segments = $3::jsonb,
               duration_seconds = $4,
               updated_at = NOW()
           WHERE id = $1::uuid`,
          [meetingId, transcriptText, JSON.stringify(segments), durationSeconds],
        );
        socketEmitter.emitToTickets('meeting:updated', { meetingId, status: 'summarizing' });
      }

      if (!transcriptText.trim()) {
        throw httpError(
          400,
          'Não foi detectada fala suficiente no áudio para gerar a ata.',
          'EMPTY_TRANSCRIPT',
        );
      }

      // Destilação estilo Whisperflow: remove assuntos paralelos e extrai ata limpa + ações
      const [users, systems] = await Promise.all([
        getRepository(User).find({ filters: { isActive: true } }),
        getRepository(SystemEntity).find({ filters: { isActive: true } }),
      ]);

      const {
        executiveSummary,
        topics,
        decisions,
        actionItems,
        filteredOutCount,
        filteredOutNotes,
      } = await distillMeetingTranscript({
        title: meeting.title,
        agenda: meeting.agenda,
        companyName: meeting.companyName,
        systemId: meeting.systemId,
        systemName: meeting.systemName,
        transcriptText,
        segments,
        users,
        systems,
      });

      // Recria apenas itens ainda pendentes ao reprocessar (preservando os já convertidos)
      await db.query(
        `DELETE FROM meeting_action_items WHERE meeting_id = $1::uuid AND status = 'pending'`,
        [meetingId],
      );

      for (const item of actionItems) {
        await db.query(
          `INSERT INTO meeting_action_items (
             meeting_id, title, description, suggested_type,
             suggested_owner_id, suggested_owner_name, suggested_system_id, suggested_due_date
           )
           VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6, $7::uuid, $8)`,
          [
            meetingId,
            item.title,
            item.description,
            item.suggestedType,
            item.suggestedOwnerId,
            item.suggestedOwnerName,
            item.suggestedSystemId,
            item.suggestedDueDate,
          ],
        );
      }

      // Se configurado para privacidade, apaga o arquivo de áudio do S3 mantendo somente a ata
      let nextAudioKey = meeting.audioStorageKey;
      if (meeting.deleteAudioAfterProcessing && meeting.audioStorageKey && env.storage.enabled) {
        await deleteObject(meeting.audioStorageKey).catch(() => undefined);
        nextAudioKey = null;
      }

      await db.query(
        `UPDATE meetings
         SET status = 'ready',
             executive_summary = $2,
             topics = $3::jsonb,
             decisions = $4::jsonb,
             filtered_out_count = $5,
             filtered_out_notes = $6,
             audio_storage_key = $7,
             error_message = NULL,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [
          meetingId,
          executiveSummary,
          JSON.stringify(topics),
          JSON.stringify(decisions),
          filteredOutCount,
          filteredOutNotes,
          nextAudioKey,
        ],
      );

      socketEmitter.emitToTickets('meeting:updated', { meetingId, status: 'ready' });
    } catch (err: any) {
      const msg = err?.message || 'Erro ao processar reunião com IA.';
      await db
        .query(
          `UPDATE meetings SET status = 'failed', error_message = $2, updated_at = NOW() WHERE id = $1::uuid`,
          [meetingId, msg],
        )
        .catch(() => undefined);
      socketEmitter.emitToTickets('meeting:updated', { meetingId, status: 'failed', error: msg });
    }
  }

  async updateMeta(
    id: string,
    patch: { title?: string; agenda?: string; visibility?: 'team' | 'private' },
    actor: MeetingActor,
  ) {
    await this.getById(id, actor.userId);
    const db = getPool();
    const sets: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [id];
    if (patch.title?.trim()) {
      params.push(patch.title.trim());
      sets.push(`title = $${params.length}`);
    }
    if (patch.agenda !== undefined) {
      params.push(patch.agenda.trim());
      sets.push(`agenda = $${params.length}`);
    }
    if (patch.visibility === 'team' || patch.visibility === 'private') {
      params.push(patch.visibility);
      sets.push(`visibility = $${params.length}`);
    }
    await db.query(`UPDATE meetings SET ${sets.join(', ')} WHERE id = $1::uuid`, params);
    return this.getById(id, actor.userId);
  }

  async deleteAudioOnly(id: string, actor: MeetingActor) {
    const db = getPool();
    const res = await db.query<{ audioStorageKey: string | null }>(
      `SELECT audio_storage_key AS "audioStorageKey" FROM meetings WHERE id = $1::uuid`,
      [id],
    );
    const key = res.rows[0]?.audioStorageKey;
    if (key && env.storage.enabled) {
      await deleteObject(key).catch(() => undefined);
    }
    await db.query(
      `UPDATE meetings SET audio_storage_key = NULL, audio_size_bytes = 0, updated_at = NOW() WHERE id = $1::uuid`,
      [id],
    );
    return this.getById(id, actor.userId);
  }

  async remove(id: string, actor: MeetingActor) {
    const db = getPool();
    const res = await db.query<{ audioStorageKey: string | null }>(
      `SELECT audio_storage_key AS "audioStorageKey" FROM meetings WHERE id = $1::uuid`,
      [id],
    );
    const key = res.rows[0]?.audioStorageKey;
    await db.query(`DELETE FROM meetings WHERE id = $1::uuid`, [id]);
    if (key && env.storage.enabled) {
      await deleteObject(key).catch(() => undefined);
    }
    socketEmitter.emitToTickets('meeting:updated', { meetingId: id, deleted: true });
    return { deleted: true, by: actor.username };
  }

  async getAudioStream(id: string, viewerUserId: string, range?: string) {
    const db = getPool();
    const res = await db.query<{
      audioStorageKey: string | null;
      audioFileName: string | null;
      audioMimeType: string | null;
    }>(
      `SELECT audio_storage_key AS "audioStorageKey", audio_file_name AS "audioFileName", audio_mime_type AS "audioMimeType"
       FROM meetings
       WHERE id = $1::uuid AND (visibility = 'team' OR created_by_id = $2::uuid)
       LIMIT 1`,
      [id, viewerUserId],
    );
    const row = res.rows[0];
    if (!row?.audioStorageKey || !env.storage.enabled) {
      throw httpError(404, 'Áudio desta reunião não está mais armazenado.', 'AUDIO_NOT_FOUND');
    }
    const s3Object = await getObjectData(row.audioStorageKey, range);
    return {
      fileName: row.audioFileName || 'reuniao.webm',
      mimeType: row.audioMimeType || 'audio/webm',
      s3Object,
    };
  }

  async convertActionItem(
    meetingId: string,
    itemId: string,
    targetType: MeetingActionType,
    override: {
      assignedToId?: string;
      systemId?: string;
      companyId?: string | null;
      title?: string;
      description?: string;
    },
    actor: MeetingActor,
  ) {
    const meeting = await this.getById(meetingId, actor.userId);
    const item = meeting.actionItems.find((ai: any) => ai.id === itemId);
    if (!item) throw httpError(404, 'Item de ação não encontrado.', 'ACTION_ITEM_NOT_FOUND');

    return convertMeetingActionItemToEntity({
      meeting,
      item,
      targetType,
      override,
      actor,
    });
  }

  async dismissActionItem(meetingId: string, itemId: string, actor: MeetingActor) {
    await this.getById(meetingId, actor.userId);
    await getPool().query(
      `UPDATE meeting_action_items SET status = 'dismissed' WHERE id = $1::uuid AND meeting_id = $2::uuid`,
      [itemId, meetingId],
    );
    return { dismissed: true };
  }
}
