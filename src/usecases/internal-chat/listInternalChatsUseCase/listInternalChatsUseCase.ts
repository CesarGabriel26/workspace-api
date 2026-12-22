import { InternalChatActor, queryHydratedInternalChats } from '../internalChat.helpers';

export default class ListInternalChatsUseCase {
  async execute(actor: InternalChatActor) {
    return queryHydratedInternalChats(actor.userId);
  }
}
