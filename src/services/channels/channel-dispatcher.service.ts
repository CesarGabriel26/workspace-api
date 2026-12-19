import { ChannelType } from '../../entities';
import logger from '../../logger';
import {
  ChannelAdapter,
  OutboundDeletePayload,
  OutboundEditPayload,
  OutboundSendPayload,
  OutboundSendResult,
} from './channel-adapter.interface';

const log = logger.scope('ChannelDispatcher');

class ChannelDispatcherService {
  private readonly adapters = new Map<ChannelType, ChannelAdapter>();

  register(adapter: ChannelAdapter): void {
    this.adapters.set(adapter.type, adapter);
    log.info(`Adaptador de canal registrado: ${adapter.type}`);
  }

  getAdapter(type: ChannelType): ChannelAdapter | undefined {
    return this.adapters.get(type);
  }

  async sendMessage(payload: OutboundSendPayload): Promise<OutboundSendResult> {
    const adapter = this.adapters.get(payload.channel.type);
    if (!adapter) {
      log.warn(`Nenhum adaptador registrado para o canal tipo "${payload.channel.type}" (${payload.channel.key})`);
      return { providerMessageId: null, status: 'sent' };
    }
    return adapter.sendMessage(payload);
  }

  async editMessage(payload: OutboundEditPayload): Promise<void> {
    const adapter = this.adapters.get(payload.channel.type);
    if (!adapter?.editMessage) return;
    await adapter.editMessage(payload);
  }

  async deleteMessage(payload: OutboundDeletePayload): Promise<void> {
    const adapter = this.adapters.get(payload.channel.type);
    if (!adapter?.deleteMessage) return;
    await adapter.deleteMessage(payload);
  }

  async downloadMedia(
    channelType: ChannelType,
    channelId: string,
    providerMessageId: string,
  ): Promise<{ buffer: Buffer; mimeType?: string } | null> {
    const adapter = this.adapters.get(channelType);
    if (!adapter?.downloadMedia) return null;
    return adapter.downloadMedia(channelId, providerMessageId);
  }
}

export const channelDispatcher = new ChannelDispatcherService();
