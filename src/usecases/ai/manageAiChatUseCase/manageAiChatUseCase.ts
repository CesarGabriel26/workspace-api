import { getRepository } from '@raymondfox/lite-orm';
import { AiChat, AiChatMessage } from '../../../entities';
import { env } from '../../../config/env';
import { httpError } from '../../../utils/http-error.util';
import { SendAiChatMessageDTO } from './manageAiChatUseCaseDTO';

const WELCOME = 'Olá! 👋 Sou sua assistente virtual. Como posso ajudar?';

export default class ManageAiChatUseCase {
  async history(userId: string) {
    const chat = await getRepository(AiChat).findOne({ filters: { userId } });
    if (!chat) return { success: true, messages: [{ role: 'assistant', content: WELCOME, timestamp: new Date() }] };
    const messages = await getRepository(AiChatMessage).find({
      filters: { aiChatId: chat.id },
      sort: { timestamp: 'asc' },
      limit: 100,
    });
    return { success: true, messages };
  }

  async send(userId: string, dto: SendAiChatMessageDTO) {
    if (!env.ai.apiKey) throw httpError(503, 'A chave do provedor de IA não está configurada.', 'AI_NOT_CONFIGURED');
    const chatRepo = getRepository(AiChat);
    const messageRepo = getRepository(AiChatMessage);
    const chat = await chatRepo.findOne({ filters: { userId } });
    const history = chat ? await messageRepo.find({ filters: { aiChatId: chat.id }, sort: { timestamp: 'asc' }, limit: 48 }) : [];
    const conversation = [
      { role: 'system', content: 'Você é a assistente do Sunny Workspace. Ajude a equipe de atendimento em português com respostas claras, práticas e objetivas. Não invente dados de clientes ou do sistema que não foram fornecidos.' },
      ...history.map((item) => ({ role: item.role, content: item.content })),
      { role: 'user', content: dto.message },
    ];
    const response = await fetch(`${env.ai.providerUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
      body: JSON.stringify({ model: env.ai.model, messages: conversation, temperature: 0.4, max_tokens: 1200 }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw httpError(502, `O provedor de IA respondeu com erro (${response.status}). ${detail.slice(0, 180)}`, 'AI_UPSTREAM_ERROR');
    }
    const payload = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const answer = payload.choices?.[0]?.message?.content?.trim();
    if (!answer) throw httpError(502, 'O provedor de IA retornou uma resposta vazia.', 'AI_EMPTY_RESPONSE');

    const now = new Date();
    const savedChat = chat
      ? (await chatRepo.update({ id: chat.id }, { lastUpdated: now }))[0] || { ...chat, lastUpdated: now }
      : await chatRepo.insert({ userId, lastUpdated: now });
    await messageRepo.insert({ aiChatId: savedChat.id, role: 'user', content: dto.message, timestamp: now });
    const assistantMessage = await messageRepo.insert({ aiChatId: savedChat.id, role: 'assistant', content: answer, timestamp: new Date() });
    const allMessages = await messageRepo.find({ filters: { aiChatId: savedChat.id }, sort: { timestamp: 'asc' } });
    if (allMessages.length > 100) {
      for (const oldMessage of allMessages.slice(0, allMessages.length - 100)) await messageRepo.delete({ id: oldMessage.id });
    }
    return { success: true, response: assistantMessage.content, message: assistantMessage };
  }

  async clear(userId: string) {
    const chatRepo = getRepository(AiChat);
    const chat = await chatRepo.findOne({ filters: { userId } });
    if (chat) {
      await getRepository(AiChatMessage).delete({ aiChatId: chat.id });
      await chatRepo.delete({ id: chat.id });
    }
    return { success: true, newMessage: { role: 'assistant', content: 'Conversa limpa! ✨ Como posso ajudar agora?', timestamp: new Date() } };
  }
}
