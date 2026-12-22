import { getPool } from '@raymondfox/lite-orm';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { httpError } from '../../utils/http-error.util';
import DevRequestUseCase from '../dev-workflow/devRequestUseCase';
import KbAdminArticlesUseCase from '../knowledge-base/kbAdminArticlesUseCase/kbAdminArticlesUseCase';
import { isUuid } from '../releases/systemUseCase';
import CreateTaskUseCase from '../task/createTaskUseCase/createTaskUseCase';
import { MeetingActionType } from './meeting-distillation.service';

export type MeetingActor = NonNullable<AuthenticatedRequest['auth']>;

export interface MeetingActionConversionInput {
  meeting: {
    title: string;
    companyId: string | null;
    systemId: string | null;
  };
  item: {
    id: string;
    title: string;
    description: string;
    suggestedOwnerId: string | null;
    suggestedSystemId: string | null;
    suggestedDueDate: string | null;
  };
  targetType: MeetingActionType;
  override: {
    assignedToId?: string;
    systemId?: string;
    companyId?: string | null;
    title?: string;
    description?: string;
  };
  actor: MeetingActor;
}

/**
 * Converte um item de ação extraído da reunião em Tarefa, Solicitação de Desenvolvimento
 * ou Rascunho de Artigo na Base de Conhecimento, e marca o item como convertido no banco.
 */
export async function convertMeetingActionItemToEntity(input: MeetingActionConversionInput) {
  const { meeting, item, targetType, override, actor } = input;
  const db = getPool();

  const title = (override.title || item.title || '').trim();
  const description =
    (override.description ?? item.description ?? '').trim() ||
    `Originado da reunião "${meeting.title}".`;

  let entityId = '';
  let entityCode = '';

  if (targetType === 'task') {
    const assignedToId =
      (override.assignedToId && isUuid(override.assignedToId) ? override.assignedToId : null) ||
      item.suggestedOwnerId ||
      actor.userId;
    const created = await new CreateTaskUseCase().execute(
      {
        title,
        description: `${description}\n\n[Origem: Reunião "${meeting.title}"]`,
        assignedToId,
        companyId: override.companyId ?? meeting.companyId ?? undefined,
        isInternal: !(override.companyId ?? meeting.companyId),
        scheduledDate: item.suggestedDueDate || undefined,
      },
      actor.userId,
    );
    entityId = created.id;
    entityCode = created.taskCode;
  } else if (targetType === 'dev_request') {
    let systemId =
      (override.systemId && isUuid(override.systemId) ? override.systemId : null) ||
      item.suggestedSystemId ||
      meeting.systemId;
    if (!systemId) {
      const firstSys = await db.query<{ id: string }>(
        `SELECT id FROM systems WHERE is_active = TRUE ORDER BY name ASC LIMIT 1`,
      );
      systemId = firstSys.rows[0]?.id || null;
    }
    if (!systemId) {
      throw httpError(
        400,
        'Cadastre ao menos um Sistema antes de converter em Solicitação de Desenvolvimento.',
        'SYSTEM_REQUIRED',
      );
    }
    const created = await new DevRequestUseCase().create(
      {
        title,
        description: `${description}\n\n[Originado da reunião "${meeting.title}"]`,
        type: 'improvement',
        priority: 'medium',
        systemId,
        companyId: override.companyId ?? meeting.companyId ?? null,
        isInternal: !(override.companyId ?? meeting.companyId),
      },
      { userId: actor.userId, username: actor.username },
    );
    entityId = created.request.id;
    entityCode = created.request.requestCode;
  } else {
    const catRes = await db.query<{ id: string }>(
      `SELECT id FROM kb_categories ORDER BY sort_order ASC, name ASC LIMIT 1`,
    );
    const categoryId = catRes.rows[0]?.id;
    if (!categoryId) {
      throw httpError(
        400,
        'Crie ao menos uma categoria na Base de Conhecimento antes de gerar o rascunho.',
        'KB_CATEGORY_REQUIRED',
      );
    }
    const html = `<h2>${title}</h2><p>${description.replace(/\n/g, '<br>')}</p><hr><p><em>Rascunho gerado automaticamente a partir da reunião "${meeting.title}".</em></p>`;
    const created = await new KbAdminArticlesUseCase().create(
      {
        title,
        categoryId,
        summary: description.slice(0, 220),
        contentHtml: html,
        tags: ['reuniao'],
        visibility: 'interno',
      },
      actor,
    );
    entityId = created.id;
    entityCode = 'KB';
  }

  await db.query(
    `UPDATE meeting_action_items
     SET status = 'converted',
         converted_entity_type = $2,
         converted_entity_id = $3::uuid,
         converted_entity_code = $4
     WHERE id = $1::uuid`,
    [item.id, targetType, entityId, entityCode],
  );

  return {
    itemId: item.id,
    convertedEntityType: targetType,
    convertedEntityId: entityId,
    convertedEntityCode: entityCode,
  };
}
