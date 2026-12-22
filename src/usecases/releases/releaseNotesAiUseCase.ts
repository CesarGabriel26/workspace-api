import { env } from '../../config/env';
import { httpError } from '../../utils/http-error.util';
import ReleasePackageUseCase from './releasePackageUseCase';

export default class ReleaseNotesAiUseCase {
  private readonly pkgUseCase = new ReleasePackageUseCase();

  async execute(packageId: string) {
    if (!env.ai.apiKey) {
      throw httpError(
        503,
        'Chave de IA (AI_API_KEY / OPENAI_API_KEY) não configurada no servidor.',
        'AI_NOT_CONFIGURED',
      );
    }

    const detail = await this.pkgUseCase.getPackageDetail(packageId);

    const versionsList = (detail.items || [])
      .map((i: any) => `- ${i.systemName}: v${i.versionString}`)
      .join('\n');

    const devsList = (detail.developments || [])
      .map((d: any) => `- [${d.type.toUpperCase()}] ${d.devCode} (${d.systemName}): ${d.title}`)
      .join('\n');

    const userPrompt = `Gere notas de versão (Release Notes) claras e profissionais em português para clientes e equipe de suporte da Sunny Soft.

PACOTE: #${detail.packageNumber} - ${detail.title}
SISTEMA PRINCIPAL: ${detail.systemName}
DESCRIÇÃO: ${detail.description || 'Nenhuma'}

VERSÕES INCLUÍDAS:
${versionsList || '- Nenhuma versão vinculada ainda'}

DEMANDAS INCLUÍDAS:
${devsList || '- Nenhuma demanda vinculada ainda'}

Organize em seções curtas (Novidades / Melhorias, Correções, Componentes atualizados e Recomendações de atualização). Texto objetivo, sem jargões técnicos excessivos.`;

    const response = await fetch(`${env.ai.providerUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: env.ai.model,
        messages: [
          {
            role: 'system',
            content:
              'Você é um especialista em produto e comunicação técnica que escreve Release Notes claros em português.',
          },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.35,
        max_tokens: 700,
      }),
    });

    if (!response.ok) {
      const txt = await response.text().catch(() => '');
      throw httpError(502, `Erro ao consultar provedor de IA (${response.status}): ${txt.slice(0, 180)}`, 'AI_UPSTREAM_ERROR');
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const releaseNotes = data.choices?.[0]?.message?.content?.trim();
    if (!releaseNotes) throw httpError(502, 'Resposta vazia da IA.', 'AI_EMPTY_RESPONSE');

    return { releaseNotes };
  }
}
