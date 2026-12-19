import { Channel, ChannelType, Client, Message, Ticket } from '../../entities';

export interface OutboundSendPayload {
  channel: Channel;
  ticket: Ticket;
  client: Client;
  message: Message;
  mediaBuffer?: Buffer;
  ptt?: boolean;
  seconds?: number;
}

export interface OutboundSendResult {
  providerMessageId?: string | null;
  status?: 'sent' | 'delivered' | 'read';
}

export interface OutboundEditPayload {
  channel: Channel;
  ticket: Ticket;
  client: Client;
  message: Message;
  newBody: string;
}

export interface OutboundDeletePayload {
  channel: Channel;
  ticket: Ticket;
  client: Client;
  message: Message;
}

export interface ChannelAdapter {
  readonly type: ChannelType;
  sendMessage(payload: OutboundSendPayload): Promise<OutboundSendResult>;
  editMessage?(payload: OutboundEditPayload): Promise<void>;
  deleteMessage?(payload: OutboundDeletePayload): Promise<void>;
  downloadMedia?(channelId: string, providerMessageId: string): Promise<{ buffer: Buffer; mimeType?: string } | null>;
}
