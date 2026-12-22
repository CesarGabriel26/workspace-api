import { getPool, getRepository } from '@raymondfox/lite-orm';
import { DEV_STATUS_LABELS } from '../../constants/dev-workflow.constants';
import {
  DevChecklistItem,
  Development,
  DevelopmentRelation,
  DevRelationType,
} from '../../entities';
import { socketEmitter } from '../../services/realtime/socket-emitter.service';
import { workNotifications } from '../../services/work-notifications.service';
import { httpError } from '../../utils/http-error.util';
import { isUuid } from '../releases/systemUseCase';
import DevThreadUseCase, { DevActor } from './devThreadUseCase';

const VALID_RELATIONS: DevRelationType[] = ['blocks', 'relates_to', 'duplicates'];

/**
 * Operações complementares de uma Demanda de Desenvolvimento:
 * - Relações estilo Jira (blocks / relates_to / duplicates)
 * - Checklist / critérios de aceite
 * - Reconciliação de anexos órfãos da descrição Quill (zero arquivos fantasma no S3)
 */
export async function addDevelopmentRelation(
  devId: string,
  input: { targetDevId: string; relationType: DevRelationType; direction?: 'outgoing' | 'incoming' },
  actor: DevActor,
): Promise<void> {
  if (!input.targetDevId || !isUuid(input.targetDevId)) {
    throw httpError(400, 'Selecione a demanda relacionada.', 'TARGET_DEV_REQUIRED');
  }
  if (devId === input.targetDevId) {
    throw httpError(400, 'Não é possível relacionar uma demanda com ela mesma.', 'SELF_RELATION');
  }
  const relType: DevRelationType = VALID_RELATIONS.includes(input.relationType)
    ? input.relationType
    : 'blocks';

  // Se direction === 'incoming' (ex: "Depende de X"), inverte source/target para armazenar sempre "X blocks devId"
  const sourceDevId = input.direction === 'incoming' ? input.targetDevId : devId;
  const targetDevId = input.direction === 'incoming' ? devId : input.targetDevId;

  const repo = getRepository(DevelopmentRelation);
  try {
    await repo.insert({
      sourceDevId,
      targetDevId,
      relationType: relType,
      createdById: actor.userId,
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      throw httpError(409, 'Este relacionamento já existe entre as demandas.', 'RELATION_DUPLICATE');
    }
    throw err;
  }

  socketEmitter.emitToTickets('dev:updated', { developmentId: devId });
}

export async function removeDevelopmentRelation(devId: string, relationId: string): Promise<void> {
  await getRepository(DevelopmentRelation).delete({ id: relationId });
  socketEmitter.emitToTickets('dev:updated', { developmentId: devId });
}

export async function addDevelopmentChecklistItem(devId: string, label: string) {
  const clean = (label || '').trim();
  if (!clean) throw httpError(400, 'Informe o texto do critério.', 'CHECKLIST_LABEL_REQUIRED');

  const maxRes = await getPool().query<{ maxPos: number }>(
    `SELECT COALESCE(MAX(position), -1)::int AS "maxPos" FROM dev_checklist_items WHERE development_id = $1::uuid`,
    [devId],
  );
  const created = await getRepository(DevChecklistItem).insert({
    developmentId: devId,
    label: clean,
    completed: false,
    position: (maxRes.rows[0]?.maxPos ?? -1) + 1,
    completedByName: null,
    completedAt: null,
  });
  socketEmitter.emitToTickets('dev:updated', { developmentId: devId });
  return created;
}

export async function updateDevelopmentChecklistItem(
  devId: string,
  itemId: string,
  patch: { completed?: boolean; label?: string },
  actor: DevActor,
) {
  const repo = getRepository(DevChecklistItem);
  const existing = await repo.findOne({ filters: { id: itemId, developmentId: devId } });
  if (!existing) throw httpError(404, 'Item não encontrado.', 'CHECKLIST_NOT_FOUND');

  const update: Record<string, unknown> = {};
  if (patch.label !== undefined && patch.label.trim()) update.label = patch.label.trim();
  if (patch.completed !== undefined) {
    update.completed = Boolean(patch.completed);
    update.completedByName = patch.completed ? actor.username : null;
    update.completedAt = patch.completed ? new Date() : null;
  }

  const [updated] = await repo.update({ id: itemId }, update);
  if (patch.completed !== undefined) {
    const dev = await getRepository(Development).findById(devId);
    if (dev) {
      await workNotifications.recordActivityAndNotify({
        entityType: 'development',
        entityId: dev.id,
        actionType: 'checklist_toggled',
        actorId: actor.userId,
        actorName: actor.username,
        message: patch.completed
          ? `Concluiu o item "${existing.label}" do checklist`
          : `Reabriu o item "${existing.label}" do checklist`,
        cardCode: dev.devCode,
        cardTitle: dev.title,
        boardLabel: 'Desenvolvimento',
        listLabel: DEV_STATUS_LABELS[dev.status],
        startedAt: dev.startedAt || dev.createdAt,
        extraRecipientIds: [dev.assignedToId, dev.createdById],
      });
    }
  }
  socketEmitter.emitToTickets('dev:updated', { developmentId: devId });
  return updated || existing;
}

export async function deleteDevelopmentChecklistItem(devId: string, itemId: string): Promise<void> {
  await getRepository(DevChecklistItem).delete({ id: itemId });
  socketEmitter.emitToTickets('dev:updated', { developmentId: devId });
}

/**
 * Remove anexos embutidos na descrição Quill que foram apagados pelo usuário ao salvar,
 * evitando arquivos fantasma no RustFS/S3. Preserva anexos ainda referenciados em solicitações vinculadas.
 */
export async function cleanupOrphanDevThreadAttachments(
  threads: DevThreadUseCase,
  threadId: string,
  descriptionHtml: string,
): Promise<void> {
  if (!threadId) return;
  const db = getPool();

  const isHtml = /<[a-z][\s\S]*>/i.test(descriptionHtml) || descriptionHtml.trim() === '';
  if (!isHtml) return;

  const reqRes = await db.query<{ description: string }>(
    `SELECT description FROM dev_requests WHERE thread_id = $1::uuid`,
    [threadId],
  );
  const combinedText = [descriptionHtml, ...reqRes.rows.map((r) => r.description || '')].join('\n');

  const referencedIds = new Set<string>();
  const regex = /\/api\/dev-threads\/[0-9a-f-]{36}\/attachments\/([0-9a-f-]{36})/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(combinedText)) !== null) {
    referencedIds.add(match[1]);
  }

  const attRes = await db.query<{ id: string }>(
    `SELECT id FROM dev_attachments WHERE thread_id = $1::uuid`,
    [threadId],
  );

  for (const row of attRes.rows) {
    if (!referencedIds.has(row.id)) {
      await threads.deleteAttachment(threadId, row.id).catch(() => undefined);
    }
  }
}
