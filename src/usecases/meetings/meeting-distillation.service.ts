import { SystemEntity, User } from '../../entities';
import {
  TranscriptSegment,
  chatCompletionJson,
} from '../../services/ai/media-intelligence.service';

export type MeetingActionType = 'task' | 'dev_request' | 'kb_article';

export interface DistilledTopic {
  title: string;
  summary: string;
  startSeconds: number;
  endSeconds: number;
}

export interface DistilledActionItem {
  title: string;
  description: string;
  suggestedType: MeetingActionType;
  suggestedOwnerId: string | null;
  suggestedOwnerName: string;
  suggestedSystemId: string | null;
  suggestedDueDate: string | null;
}

export interface DistilledMeetingResult {
  executiveSummary: string;
  topics: DistilledTopic[];
  decisions: string[];
  actionItems: DistilledActionItem[];
  filteredOutCount: number;
  filteredOutNotes: string;
}

interface RawDistilledMeetingJson {
  executiveSummary?: string;
  topics?: Array<{
    title?: string;
    summary?: string;
    startSeconds?: number;
    endSeconds?: number;
  }>;
  decisions?: string[];
  actionItems?: Array<{
    title?: string;
    description?: string;
    suggestedType?: string;
    suggestedOwnerName?: string;
    suggestedSystemName?: string;
    suggestedDueDate?: string | null;
  }>;
  filteredOutCount?: number;
  filteredOutNotes?: string;
}

export function formatSecondsMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function matchEntityByName<T extends { id: string }>(
  items: T[],
  getName: (item: T) => string,
  query: string | undefined,
): T | null {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) return null;
  const exact = items.find((i) => getName(i).toLowerCase() === clean);
  if (exact) return exact;
  return (
    items.find((i) => {
      const n = getName(i).toLowerCase();
      return n.includes(clean) || clean.includes(n.split(/\s+/)[0]);
    }) || null
  );
}

/**
 * Normaliza o JSON retornado pelo LLM (estilo Whisperflow), garantindo campos limpos
 * e mapeando responsáveis/sistemas existentes.
 */
export function normalizeDistilledMeeting(
  raw: RawDistilledMeetingJson,
  context: {
    users: Array<Pick<User, 'id' | 'username'>>;
    systems: Array<Pick<SystemEntity, 'id' | 'name'>>;
    defaultSystemId: string | null;
  },
): DistilledMeetingResult {
  const executiveSummary = (raw.executiveSummary || '').trim();
  const topics: DistilledTopic[] = Array.isArray(raw.topics)
    ? raw.topics
        .filter((t) => t?.title?.trim())
        .map((t) => ({
          title: String(t.title).trim(),
          summary: String(t.summary || '').trim(),
          startSeconds: Math.max(0, Math.round(Number(t.startSeconds) || 0)),
          endSeconds: Math.max(0, Math.round(Number(t.endSeconds) || 0)),
        }))
    : [];

  const decisions = Array.isArray(raw.decisions)
    ? raw.decisions.map((d) => String(d || '').trim()).filter(Boolean)
    : [];

  const filteredOutCount = Math.max(0, Math.round(Number(raw.filteredOutCount) || 0));
  const filteredOutNotes = (raw.filteredOutNotes || '').trim();

  const actionItems: DistilledActionItem[] = [];
  if (Array.isArray(raw.actionItems)) {
    for (const item of raw.actionItems) {
      const itemTitle = String(item?.title || '').trim();
      if (!itemTitle) continue;
      const rawType = String(item.suggestedType || 'task');
      const suggestedType: MeetingActionType =
        rawType === 'dev_request' || rawType === 'kb_article' ? rawType : 'task';
      const owner = matchEntityByName(context.users, (u) => u.username, item.suggestedOwnerName);
      const sys =
        matchEntityByName(context.systems, (s) => s.name, item.suggestedSystemName) ||
        (context.defaultSystemId
          ? context.systems.find((s) => s.id === context.defaultSystemId) || null
          : null);
      const due =
        item.suggestedDueDate && /^\d{4}-\d{2}-\d{2}$/.test(item.suggestedDueDate)
          ? item.suggestedDueDate
          : null;

      actionItems.push({
        title: itemTitle.slice(0, 250),
        description: String(item.description || '').trim(),
        suggestedType,
        suggestedOwnerId: owner?.id || null,
        suggestedOwnerName: owner?.username || String(item.suggestedOwnerName || '').trim(),
        suggestedSystemId: sys?.id || null,
        suggestedDueDate: due,
      });
    }
  }

  return {
    executiveSummary,
    topics,
    decisions,
    actionItems,
    filteredOutCount,
    filteredOutNotes,
  };
}

/**
 * Executa a destilação Whisperflow via LLM: descarta assuntos paralelos/informais
 * e extrai resumo executivo, tópicos com timestamp, decisões e itens acionáveis.
 */
export async function distillMeetingTranscript(input: {
  title: string;
  agenda: string;
  companyName: string | null;
  systemId: string | null;
  systemName: string | null;
  transcriptText: string;
  segments: TranscriptSegment[];
  users: Array<Pick<User, 'id' | 'username' | 'department'>>;
  systems: Array<Pick<SystemEntity, 'id' | 'name' | 'code'>>;
}): Promise<DistilledMeetingResult> {
  const timestampedTranscript =
    input.segments.length > 0
      ? input.segments
          .map((s) => `[${formatSecondsMmSs(s.start)}-${formatSecondsMmSs(s.end)}] ${s.text}`)
          .join('\n')
          .slice(0, 48_000)
      : input.transcriptText.slice(0, 48_000);

  const raw = await chatCompletionJson<RawDistilledMeetingJson>(
    `Você é um secretário executivo técnico especialista em destilação de reuniões (estilo Whisperflow) para uma empresa de software (atendimento + desenvolvimento).
Sua regra PRINCIPAL é FILTRAR RUÍDO:
- IGNORE COMPLETAMENTE cumprimentos longos, piadas, assuntos pessoais/paralelos (almoço, clima, futebol, família, conversas de corredor, testes de microfone, pausas sem conteúdo).
- Extraia SOMENTE o que é relevante para trabalho, produto, suporte, clientes, decisões técnicas e encaminhamentos.
- Responda SEMPRE em JSON válido em português brasileiro.`,
    `Analise a transcrição abaixo e produza uma ata limpa e acionável.

CONTEXTO DA REUNIÃO:
- Título: ${input.title}
- Pauta / Foco principal: ${input.agenda || '(não informada — foque em todo assunto profissional/técnico e descarte conversas paralelas)'}
- Empresa vinculada: ${input.companyName || '(reunião interna)'}
- Sistema vinculado: ${input.systemName || '(não especificado)'}

EQUIPE ATIVA (use estes nomes ao sugerir responsáveis quando fizer sentido):
${input.users.map((u) => `- ${u.username} (${u.department})`).join('\n') || '(sem lista)'}

SISTEMAS CADASTRADOS:
${input.systems.map((s) => `- ${s.name} (${s.code})`).join('\n') || '(sem lista)'}

TRANSCRIÇÃO COM TIMESTAMPS (MM:SS):
${timestampedTranscript}

Retorne EXATAMENTE este JSON:
{
  "executiveSummary": "Resumo objetivo em 3 a 6 tópicos curtos (separados por quebra de linha começando com '• '), zero enrolação e zero assunto paralelo.",
  "topics": [
    {
      "title": "Nome curto do tópico relevante",
      "summary": "O que foi discutido neste tópico de forma direta",
      "startSeconds": 0,
      "endSeconds": 60
    }
  ],
  "decisions": ["Decisão fechada 1", "Decisão fechada 2"],
  "actionItems": [
    {
      "title": "Ação clara e direta",
      "description": "Detalhes técnicos ou contexto necessário",
      "suggestedType": "task | dev_request | kb_article",
      "suggestedOwnerName": "Nome de um membro da equipe citado ou vazio",
      "suggestedSystemName": "Nome do sistema relacionado ou vazio",
      "suggestedDueDate": "YYYY-MM-DD ou null"
    }
  ],
  "filteredOutCount": 0,
  "filteredOutNotes": "Frase curta descrevendo quantos/quais tipos de trechos paralelos foram descartados (ex: '3 trechos informais/paralelos descartados')"
}`,
    2800,
  );

  return normalizeDistilledMeeting(raw, {
    users: input.users,
    systems: input.systems,
    defaultSystemId: input.systemId,
  });
}
