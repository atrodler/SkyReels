import * as atp from './atp';
import { demoChat, isDemoId } from './demoChat';
import type { Conversation } from '../types';

/*
 * Chat actions for the Messages page. Demo conversations (ids "demo-…",
 * Settings → Advanced → Demo Messages) stay on this device; every other
 * conversation goes to Bluesky. All of them throw on failure.
 */

export const getChatMessages = (convoId: string) =>
    isDemoId(convoId) ? demoChat.getMessages(convoId) : atp.getChatMessages(convoId);
export const sendChatMessage = (convoId: string, text: string) =>
    isDemoId(convoId) ? demoChat.send(convoId, text) : atp.sendChatMessage(convoId, text);
export const markConversationRead = (convoId: string) =>
    isDemoId(convoId) ? demoChat.markRead(convoId) : atp.markConversationRead(convoId);
export const setConversationMuted = (convoId: string, muted: boolean) =>
    isDemoId(convoId) ? demoChat.setMuted(convoId, muted) : atp.setConversationMuted(convoId, muted);
export const leaveConversation = (convoId: string) =>
    isDemoId(convoId) ? demoChat.leave(convoId) : atp.leaveConversation(convoId);
export const acceptConversation = (convoId: string) =>
    isDemoId(convoId) ? demoChat.accept(convoId) : atp.acceptConversation(convoId);
export const setMessageReaction = (convoId: string, messageId: string, value: string, on: boolean) =>
    isDemoId(convoId) ? demoChat.react(convoId, messageId, value, on) : atp.setMessageReaction(convoId, messageId, value, on);
export const deleteMessageForMe = (convoId: string, messageId: string) =>
    isDemoId(convoId) ? demoChat.deleteMessage(convoId, messageId) : atp.deleteMessageForMe(convoId, messageId);
/** Marks it read without waiting (opening a chat). */
export const updateReadStatus = (convoId: string) => {
    if (isDemoId(convoId)) { demoChat.markRead(convoId); return; }
    atp.updateReadStatus(convoId);
};

/** Unread messages, not counting requests or muted conversations: the dock's red dot and the menu's badge. */
export const countUnread = (convos: Conversation[]) =>
    convos.reduce((n, c) => n + (c.status !== 'request' && !c.muted ? c.unreadCount || 0 : 0), 0);

/** How many unread messages there are (demo ones too when they are on). Throws. */
export const countUnreadChats = async (withDemo: boolean) =>
    (withDemo ? countUnread(await demoChat.listConversations()) : 0) + await atp.countUnreadMessages();

/** The list: Bluesky's conversations, plus the demo ones when they are on, newest first. */
export const getConversations = async (cursor: string | undefined, limit: number, withDemo: boolean) => {
    const real = await atp.getConversations(cursor, limit);
    if (!withDemo || cursor) return real;
    const demo = await demoChat.listConversations();
    const time = (c: { lastMessageDate?: string }) => new Date(c.lastMessageDate || 0).getTime();
    return { ...real, conversations: [...real.conversations, ...demo].sort((a, b) => time(b) - time(a)) };
};

export const startConversation = atp.startConversation;
