import { whatsappChannelManager } from '../../../services/channels/whatsapp/whatsapp-channel.manager';

export default class DisconnectWhatsAppUseCase {
  async execute(channelId: string) {
    return whatsappChannelManager.disconnect(channelId);
  }
}
