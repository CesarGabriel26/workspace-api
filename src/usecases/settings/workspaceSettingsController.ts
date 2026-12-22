import { getDatabase, getRepository } from '@raymondfox/lite-orm';
import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth.middleware';
import { BusinessHours, BotMenuOption, BotMessage, CloseReason, CloseReasonActivity, QuickReply } from '../../entities';
import { httpError } from '../../utils/http-error.util';

const BOT_DEFAULTS: Record<string, { label: string; description: string; content: string }> = {
  welcome: { label: 'Boas-vindas', description: 'Primeira resposta ao contato.', content: 'Olá *{{nome|cliente}}*, seja bem-vindo à Sunny Soft!\n\n{{menu}}' },
  invalidOption: { label: 'Opção inválida', description: 'Resposta para opção fora do menu.', content: 'Não reconhecemos essa opção. Por favor, escolha uma opção do menu:\n\n{{menu}}' },
  financialInvoiceLink: { label: 'Link de faturas', description: 'Resposta de acesso a faturas.', content: 'Acesse suas faturas em https://faturas.sunnysoft.com.br/invoices/{{cnpj}}' },
  closure: { label: 'Encerramento', description: 'Mensagem enviada ao encerrar atendimento.', content: 'Seu atendimento foi encerrado por {{atendente}}. Se precisar, envie uma nova mensagem.' },
  awayHours: { label: 'Fora do horário', description: 'Resposta fora do expediente.', content: 'Recebemos sua mensagem. Retornaremos no próximo horário de atendimento.' },
};

const DEFAULT_HOURS = {
  timezone: 'America/Sao_Paulo',
  days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, isOpen: weekday >= 1 && weekday <= 5, start: '08:00', end: '18:00' })),
  holidays: [] as string[],
};

const actor = (req: AuthenticatedRequest) => ({ userId: req.auth!.userId, username: req.auth!.username });

export class WorkspaceSettingsController {
  async listQuickReplies(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.json(await getRepository(QuickReply).find({ sort: { shortcut: 'asc' } })); } catch (e) { next(e); }
  }
  async createQuickReply(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const created = await getRepository(QuickReply).insert({ ...req.body, shortcut: req.body.shortcut.toLowerCase().replace(/^\/+/, ''), createdBy: actor(req).username });
      res.status(201).json(created);
    } catch (e) { next(e); }
  }
  async updateQuickReply(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const repo = getRepository(QuickReply);
      const current = await repo.findById(String(req.params.id));
      if (!current) throw httpError(404, 'Resposta rápida não encontrada.', 'QUICK_REPLY_NOT_FOUND');
      const patch: Partial<QuickReply> = { ...req.body, updatedBy: actor(req).username };
      if (patch.shortcut) patch.shortcut = patch.shortcut.toLowerCase().replace(/^\/+/, '');
      const [updated] = await repo.update({ id: current.id }, patch);
      res.json(updated || { ...current, ...patch });
    } catch (e) { next(e); }
  }
  async deleteQuickReply(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { await getRepository(QuickReply).delete({ id: String(req.params.id) }); res.json({ deleted: true }); } catch (e) { next(e); }
  }

  async listClosures(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const reasons = await getRepository(CloseReason).find({ filters: { isActive: true }, sort: { reason: 'asc' } });
      const result = await Promise.all(reasons.map(async (reason) => ({
        ...reason,
        activities: await getRepository(CloseReasonActivity).find({ filters: { closeReasonId: reason.id }, sort: { activity: 'asc' } }),
      })));
      res.json(result);
    } catch (e) { next(e); }
  }
  async createClosure(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await getDatabase().transaction(async (_client, tx) => {
        const reason = await tx.getRepository(CloseReason).insert({ reason: req.body.reason.trim(), isActive: true });
        const activities: string[] = [...new Set<string>((req.body.activities || []).map((item: string) => item.trim()).filter(Boolean))];
        const rows = [];
        for (const activity of activities) rows.push(await tx.getRepository(CloseReasonActivity).insert({ closeReasonId: reason.id, activity }));
        return { ...reason, activities: rows };
      });
      res.status(201).json(result);
    } catch (e) { next(e); }
  }
  async updateClosure(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const result = await getDatabase().transaction(async (_client, tx) => {
        const reasonRepo = tx.getRepository(CloseReason);
        const activityRepo = tx.getRepository(CloseReasonActivity);
        const current = await reasonRepo.findById(String(req.params.id));
        if (!current) throw httpError(404, 'Motivo de encerramento não encontrado.', 'CLOSE_REASON_NOT_FOUND');
        const [reason] = await reasonRepo.update({ id: current.id }, { reason: req.body.reason.trim() });
        await activityRepo.delete({ closeReasonId: current.id });
        const activities = [];
        const activityNames: string[] = [...new Set<string>((req.body.activities || []).map((item: string) => item.trim()).filter(Boolean))];
        for (const activity of activityNames) {
          activities.push(await activityRepo.insert({ closeReasonId: current.id, activity }));
        }
        return { ...(reason || current), activities };
      });
      res.json(result);
    } catch (e) { next(e); }
  }
  async deleteClosure(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { await getRepository(CloseReason).update({ id: String(req.params.id) }, { isActive: false }); res.json({ deleted: true }); } catch (e) { next(e); }
  }
  async deleteClosureActivity(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const activity = await getRepository(CloseReasonActivity).findById(String(req.params.activityId));
      if (!activity || activity.closeReasonId !== String(req.params.id)) throw httpError(404, 'Atividade não encontrada.', 'CLOSE_ACTIVITY_NOT_FOUND');
      await getRepository(CloseReasonActivity).delete({ id: activity.id });
      res.json({ deleted: true });
    } catch (e) { next(e); }
  }

  async getBusinessHours(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const record = await getRepository(BusinessHours).findOne({ sort: { updatedAt: 'desc' } });
      res.json(record || DEFAULT_HOURS);
    } catch (e) { next(e); }
  }
  async updateBusinessHours(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const repo = getRepository(BusinessHours);
      const current = await repo.findOne({ sort: { updatedAt: 'desc' } });
      const value = { timezone: req.body.timezone, days: req.body.days, holidays: req.body.holidays || [], updatedBy: actor(req).username };
      const result = current ? (await repo.update({ id: current.id }, value))[0] || { ...current, ...value } : await repo.insert(value);
      const now = new Date();
      const local = new Date(now.toLocaleString('en-US', { timeZone: value.timezone }));
      const day = value.days.find((item: any) => item.weekday === local.getDay());
      const hhmm = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;
      const date = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`;
      const holiday = value.holidays.some((item: string) => item === `${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}` || item === date);
      res.json({ ...result, isOpenNow: Boolean(day?.isOpen && !holiday && hhmm >= day.start && hhmm < day.end) });
    } catch (e) { next(e); }
  }

  async listBotMessages(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const saved = await getRepository(BotMessage).find({ sort: { key: 'asc' } });
      const byKey = new Map(saved.map((item) => [item.key, item]));
      res.json(Object.entries(BOT_DEFAULTS).map(([key, def]) => ({
        ...(byKey.get(key) || { key, content: def.content, isEnabled: true, updatedBy: null, isCustomized: false }),
        key,
        label: def.label,
        description: def.description,
        isCustomized: byKey.has(key),
      })));
    } catch (e) { next(e); }
  }
  async updateBotMessage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = String(req.params.key);
      if (!BOT_DEFAULTS[key]) throw httpError(404, 'Modelo de mensagem não encontrado.', 'BOT_MESSAGE_NOT_FOUND');
      const repo = getRepository(BotMessage);
      const current = await repo.findOne({ filters: { key } });
      const patch = { key, content: req.body.content, isEnabled: req.body.isEnabled ?? true, updatedBy: actor(req).username };
      const result = current ? (await repo.update({ id: current.id }, patch))[0] || { ...current, ...patch } : await repo.insert(patch);
      res.json(result);
    } catch (e) { next(e); }
  }
  async resetBotMessage(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = String(req.params.key);
      if (!BOT_DEFAULTS[key]) throw httpError(404, 'Modelo de mensagem não encontrado.', 'BOT_MESSAGE_NOT_FOUND');
      const current = await getRepository(BotMessage).findOne({ filters: { key } });
      if (current) await getRepository(BotMessage).delete({ id: current.id });
      res.json({ key, content: BOT_DEFAULTS[key].content, isEnabled: true, reset: true });
    } catch (e) { next(e); }
  }
  async listBotMenu(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.json(await getRepository(BotMenuOption).find({ sort: { sortOrder: 'asc' } })); } catch (e) { next(e); }
  }
  async createBotMenu(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { res.status(201).json(await getRepository(BotMenuOption).insert({ ...req.body, optionKey: req.body.optionKey.trim(), updatedBy: actor(req).username })); } catch (e) { next(e); }
  }
  async updateBotMenu(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const repo = getRepository(BotMenuOption);
      const current = await repo.findById(String(req.params.id));
      if (!current) throw httpError(404, 'Opção de menu não encontrada.', 'BOT_MENU_NOT_FOUND');
      const [updated] = await repo.update({ id: current.id }, { ...req.body, updatedBy: actor(req).username });
      res.json(updated || { ...current, ...req.body });
    } catch (e) { next(e); }
  }
  async deleteBotMenu(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try { await getRepository(BotMenuOption).delete({ id: String(req.params.id) }); res.json({ deleted: true }); } catch (e) { next(e); }
  }
}
