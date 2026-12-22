import { NextFunction, Response } from 'express';
import { getPool } from '@raymondfox/lite-orm';
import { env } from '../../../config/env';
import { AuthenticatedRequest } from '../../../middleware/auth.middleware';
import { chatCompletionJson } from '../../../services/ai/media-intelligence.service';
import { httpError } from '../../../utils/http-error.util';
import { isUuid } from '../../releases/systemUseCase';

interface CandidateArticle {
  id: string;
  title: string;
  slug: string;
  summary: string;
  tags: string[];
  categoryName: string;
}

const suggestKbArticlesController = {
  async handle(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const ticketId = String(req.body?.ticketId || '').trim();
      if (!ticketId || !isUuid(ticketId)) {
        throw httpError(400, 'Informe um ticketId válido.', 'INVALID_TICKET_ID');
      }

      const db = getPool();
      const [msgRes, kbRes] = await Promise.all([
        db.query<{ body: string; transcription: string | null; direction: string }>(
          `SELECT body, transcription, direction
           FROM messages
           WHERE ticket_id = $1::uuid AND deleted = FALSE AND visibility <> 'internal'
           ORDER BY timestamp DESC
           LIMIT 18`,
          [ticketId],
        ),
        db.query<CandidateArticle>(
          `SELECT
             a.id,
             a.title,
             a.slug,
             a.summary,
             a.tags,
             c.name AS "categoryName"
           FROM kb_articles a
           INNER JOIN kb_categories c ON c.id = a.category_id
           WHERE a.status = 'publicado' AND a.visibility = 'publico'
           ORDER BY a.views DESC, a.updated_at DESC
           LIMIT 60`,
        ),
      ]);

      const articles = kbRes.rows;
      if (!articles.length) {
        res.json({ items: [] });
        return;
      }

      const conversation = msgRes.rows
        .reverse()
        .map((m) => {
          const text = (m.body || m.transcription || '').trim();
          if (!text) return '';
          const who = m.direction === 'outbound' || m.direction === 'sent' ? 'Atendente' : 'Cliente';
          return `${who}: ${text}`;
        })
        .filter(Boolean)
        .join('\n')
        .slice(0, 4500);

      if (!conversation) {
        res.json({ items: [] });
        return;
      }

      if (env.ai.apiKey) {
        try {
          const catalog = articles
            .map(
              (a) =>
                `- ID:${a.id} | "${a.title}" (${a.categoryName}) | tags: ${(a.tags || []).join(', ')} | resumo: ${(a.summary || '').slice(0, 140)}`,
            )
            .join('\n');

          const aiResult = await chatCompletionJson<{
            suggestions?: Array<{ id?: string; reason?: string }>;
          }>(
            'Você seleciona artigos públicos da Base de Conhecimento relevantes para responder a um atendimento de suporte. Responda SEMPRE em JSON válido. Só retorne artigos que realmente ajudam no problema atual (0 a 3 itens).',
            `CONVERSA DO ATENDIMENTO:
${conversation}

ARTIGOS PÚBLICOS DISPONÍVEIS:
${catalog}

Retorne JSON:
{
  "suggestions": [
    { "id": "UUID do artigo", "reason": "Motivo curto em 1 frase do porquê este artigo resolve a dúvida" }
  ]
}`,
            600,
          );

          const byId = new Map(articles.map((a) => [a.id, a]));
          const ranked = (aiResult.suggestions || [])
            .map((s) => {
              const art = s?.id ? byId.get(s.id) : undefined;
              if (!art) return null;
              return {
                id: art.id,
                title: art.title,
                slug: art.slug,
                summary: art.summary,
                categoryName: art.categoryName,
                reason: (s.reason || '').trim(),
              };
            })
            .filter(Boolean)
            .slice(0, 3);

          res.json({ items: ranked });
          return;
        } catch {
          // fallback lexical abaixo
        }
      }

      // Fallback lexical rápido sem IA
      const tokens = new Set(
        conversation
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 4),
      );

      const scored = articles
        .map((a) => {
          const hay = `${a.title} ${a.summary} ${(a.tags || []).join(' ')} ${a.categoryName}`
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');
          let score = 0;
          for (const t of tokens) {
            if (hay.includes(t)) score += 1;
          }
          return { art: a, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => ({
          id: x.art.id,
          title: x.art.title,
          slug: x.art.slug,
          summary: x.art.summary,
          categoryName: x.art.categoryName,
          reason: 'Correspondência por palavras-chave da conversa.',
        }));

      res.json({ items: scored });
    } catch (err) {
      next(err);
    }
  },
};

export default suggestKbArticlesController;
