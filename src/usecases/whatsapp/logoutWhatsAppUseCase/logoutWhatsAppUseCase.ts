import { whatsappChannelManager } from '../../../services/channels/whatsapp/whatsapp-channel.manager';

export default class LogoutWhatsAppUseCase {
  async execute(channelId: string) {
    return whatsappChannelManager.logout(channelId);
  }
}
