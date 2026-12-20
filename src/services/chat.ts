import * as atp from './atp';
import type { Conversation } from '../types';

/*
 * Chat actions for the Messages page, all through Bluesky. All of them throw on failure.
 */

export const getChatMessages = atp.getChatMessages;
export const sendChatMessage = atp.sendChatMessage;
export const markConversationRead = atp.markConversationRead;
export const setConversationMuted = atp.setConversationMuted;
export const leaveConversation = atp.leaveConversation;
export const acceptConversation = atp.acceptConversation;
export const setMessageReaction = atp.setMessageReaction;
export const deleteMessageForMe = atp.deleteMessageForMe;
/** Marks it read without waiting (opening a chat). */
export const updateReadStatus = atp.updateReadStatus;

/** Unread messages, not counting requests or muted conversations: the dock's red dot and the menu's badge. */
export const countUnread = (convos: Conversation[]) =>
    convos.reduce((n, c) => n + (c.status !== 'request' && !c.muted ? c.unreadCount || 0 : 0), 0);

/** How many unread messages there are. Throws. */
export const countUnreadChats = atp.countUnreadMessages;

/** The list of conversations, newest first. */
export const getConversations = atp.getConversations;

export const startConversation = atp.startConversation;
