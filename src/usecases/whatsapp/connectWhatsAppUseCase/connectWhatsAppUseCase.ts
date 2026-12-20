import { whatsappChannelManager } from '../../../services/channels/whatsapp/whatsapp-channel.manager';

export default class ConnectWhatsAppUseCase {
  async execute(channelId: string) {
    return whatsappChannelManager.connect(channelId);
  }
}
