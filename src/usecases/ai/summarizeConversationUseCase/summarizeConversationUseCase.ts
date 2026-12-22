import { getRepository } from '@raymondfox/lite-orm';
import { Message, SystemEntity, Ticket } from '../../../entities';
import { env } from '../../../config/env';
import { httpError } from '../../../utils/http-error.util';
import { SummarizeConversationDTO } from './summarizeConversationUseCaseDTO';

export default class SummarizeConversationUseCase {
  async execute(dto: SummarizeConversationDTO) {
    const { ticketId, mode } = dto;

    if (!env.ai.apiKey) {
      throw httpError(
        503,
        'Chave de IA (AI_API_KEY / OPENAI_API_KEY) não configurada no servidor.',
        'AI_NOT_CONFIGURED',
      );
    }

    const ticket = await getRepository(Ticket).findById(ticketId);
    if (!ticket) {
      throw httpError(404, 'Atendimento não encontrado.', 'TICKET_NOT_FOUND');
    }

    const messages = await getRepository(Message).find({
      filters: { ticketId: ticket.id, deleted: false },
      sort: { timestamp: 'asc' },
      limit: 120,
    });

    const relevantLines: string[] = [];
    for (const msg of messages) {
      if (msg.visibility === 'internal') continue;
      const type = (msg.type || 'text').toLowerCase();
      if (type === 'system' || type === 'transfer' || type === 'call_log') continue;

      let content = '';
      let prefix = '';

      if ((type === 'text' || type === 'chat') && msg.body?.trim()) {
        content = msg.body.trim();
      } else if ((type === 'audio' || type === 'ptt') && msg.transcription?.trim()) {
        content = msg.transcription.trim();
        prefix = '[ÁUDIO] ';
      } else if (type === 'image' && msg.imageAnalysis?.trim()) {
        content = msg.imageAnalysis.trim();
        prefix = '[IMAGEM] ';
      } else if (type === 'document' && msg.pdfSummary?.trim()) {
        content = msg.pdfSummary.trim();
        prefix = '[PDF] ';
      } else if (msg.body?.trim()) {
        content = msg.body.trim();
      }

      if (!content) continue;
      const actor = msg.direction === 'outbound' || msg.direction === 'sent' ? 'Atendente' : 'Cliente';
      const ts = new Date(msg.timestamp).toLocaleString('pt-BR');
      relevantLines.push(`[${ts}] ${actor}: ${prefix}${content}`);
    }

    if (relevantLines.length === 0) {
      throw httpError(
        400,
        'Não há conteúdo suficiente na conversa para gerar resumo com IA.',
        'EMPTY_CONVERSATION',
      );
    }

    const conversationContext = relevantLines.join('\n');

    const isTaskMode = mode === 'task';
    const isDevRequestMode = mode === 'dev-request';
    const isJsonMode = isTaskMode || isDevRequestMode;

    const systems = isDevRequestMode
      ? await getRepository(SystemEntity).find({ filters: { isActive: true } })
      : [];
    const systemsCatalog = systems.map((s) => `- ${s.id} | ${s.name} (${s.code})`).join('\n');

    const systemPrompt = isDevRequestMode
      ? 'Você é um analista de produto/sistemas especializado em transformar atendimentos de suporte em solicitações técnicas claras de desenvolvimento (bug ou melhoria). Responda SEMPRE em JSON válido.'
      : isTaskMode
        ? 'Você é um assistente técnico especializado em transformar conversas de suporte em tarefas claras e objetivas para a equipe. Responda SEMPRE em JSON válido.'
        : 'Você é um assistente especializado em resumir conversas de atendimento ao cliente de forma clara, objetiva e estruturada em português.';

    const userPrompt = isDevRequestMode
      ? `Analise a conversa abaixo e transforme-a em uma Solicitação de Desenvolvimento.

SISTEMAS CADASTRADOS:
${systemsCatalog || '(nenhum sistema cadastrado ainda)'}

CONVERSA:
${conversationContext}

Responda APENAS um JSON válido no formato:
{
  "suggestedTitle": "Título objetivo do bug ou melhoria (máximo 90 caracteres)",
  "summary": "Descrição técnica clara com cenário do cliente, comportamento atual, comportamento esperado e impacto (máximo 180 palavras, sem markdown)",
  "type": "bug" | "improvement" | "legislative",
  "priority": "low" | "medium" | "high" | "urgent",
  "suggestedSystemId": "UUID exato de um sistema da lista acima que melhor corresponde, ou string vazia se não der para identificar",
  "suggestedModule": "Nome curto do módulo/tela afetado (ex: Fiscal, PDV, Relatórios), ou vazio"
}`
      : isTaskMode
        ? `Analise a conversa abaixo e transforme-a em uma tarefa para a equipe.

CONVERSA:
${conversationContext}

Responda APENAS um JSON válido no formato:
{
  "suggestedTitle": "Título curto e objetivo da tarefa (máximo 80 caracteres)",
  "summary": "Descrição clara da tarefa com problema relatado, contexto importante e próximos passos (máximo 150 palavras, sem markdown)"
}`
        : `Você é um assistente especializado em resumir conversas de atendimento ao cliente.

CONVERSA:
${conversationContext}

INSTRUÇÕES:
- Faça um resumo claro e objetivo da conversa (máximo 150 palavras)
- Identifique o problema principal do cliente, soluções propostas e status atual
- Use exatamente o formato abaixo:

🔍 PROBLEMA
[Descreva o problema principal em 1-2 linhas]

💡 SOLUÇÃO
[O que foi feito ou proposto para resolver]

📊 STATUS
[Situação atual: Resolvido/Em andamento/Aguardando/etc.]

📝 OBSERVAÇÕES
[Informações relevantes adicionais, se houver]`;

    const isOfficialOpenAi = env.ai.providerUrl.includes('api.openai.com');
    const endpoint = `${env.ai.providerUrl}/chat/completions`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: 600,
        ...(isJsonMode && isOfficialOpenAi ? { response_format: { type: 'json_object' } } : {}),
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw httpError(
        502,
        `Erro ao consultar provedor de IA (${response.status}): ${errText.slice(0, 200)}`,
        'AI_UPSTREAM_ERROR',
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content?.trim();
    if (!rawContent) {
      throw httpError(502, 'Resposta vazia da IA.', 'AI_EMPTY_RESPONSE');
    }

    if (isDevRequestMode) {
      try {
        const cleanedJson = rawContent
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const parsed = JSON.parse(cleanedJson) as {
          suggestedTitle?: string;
          summary?: string;
          type?: string;
          priority?: string;
          suggestedSystemId?: string;
          suggestedModule?: string;
        };
        const validSystemId = systems.some((s) => s.id === parsed.suggestedSystemId)
          ? parsed.suggestedSystemId!
          : systems[0]?.id || '';
        return {
          success: true,
          suggestedTitle: (parsed.suggestedTitle || `Solicitação #${ticket.code}`).trim(),
          summary: (parsed.summary || rawContent).replace(/\*\*/g, '').trim(),
          type: ['bug', 'improvement', 'legislative'].includes(parsed.type || '')
            ? parsed.type
            : 'improvement',
          priority: ['low', 'medium', 'high', 'urgent'].includes(parsed.priority || '')
            ? parsed.priority
            : 'medium',
          suggestedSystemId: validSystemId,
          suggestedModule: (parsed.suggestedModule || '').trim(),
          messagesAnalyzed: relevantLines.length,
        };
      } catch {
        return {
          success: true,
          suggestedTitle: `Solicitação #${ticket.code}`,
          summary: rawContent.replace(/\*\*/g, '').trim(),
          type: 'improvement',
          priority: 'medium',
          suggestedSystemId: systems[0]?.id || '',
          suggestedModule: '',
          messagesAnalyzed: relevantLines.length,
        };
      }
    }

    if (isTaskMode) {
      try {
        const cleanedJson = rawContent
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const parsed = JSON.parse(cleanedJson) as { suggestedTitle?: string; summary?: string };
        return {
          success: true,
          suggestedTitle: (parsed.suggestedTitle || `Atendimento #${ticket.code}`).trim(),
          summary: (parsed.summary || rawContent).replace(/\*\*/g, '').trim(),
          messagesAnalyzed: relevantLines.length,
        };
      } catch {
        return {
          success: true,
          suggestedTitle: `Atendimento #${ticket.code}`,
          summary: rawContent.replace(/\*\*/g, '').trim(),
          messagesAnalyzed: relevantLines.length,
        };
      }
    }

    return {
      success: true,
      summary: rawContent.replace(/\*\*/g, '').trim(),
      messagesAnalyzed: relevantLines.length,
    };
  }
}
