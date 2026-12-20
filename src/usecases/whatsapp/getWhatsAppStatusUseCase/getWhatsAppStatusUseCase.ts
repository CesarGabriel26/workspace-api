import { whatsappChannelManager } from '../../../services/channels/whatsapp/whatsapp-channel.manager';

export default class GetWhatsAppStatusUseCase {
  execute(channelId: string) {
    return whatsappChannelManager.getStatus(channelId);
  }
}
