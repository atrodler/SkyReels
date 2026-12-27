import { useEffect, useRef, useState } from 'react';
import { useUnreadChatsQuery, useUnreadNotificationsQuery } from '../../hooks/useQueries';
import { getNotifications } from '../../services/atp';
import { getConversations } from '../../services/chat';
import { showSystemNotice, useSystemNotices, wordsOf } from '../../services/systemNotices';
import type { Notification } from '../../types';

const APP = 'SkyReels';
/** More than these at once are told together. */
const MOST = 3;

const useHidden = () => {
    const [hidden, setHidden] = useState(document.hidden);
    useEffect(() => {
        const on = () => setHidden(document.hidden);
        document.addEventListener('visibilitychange', on);
        return () => document.removeEventListener('visibilitychange', on);
    }, []);
    return hidden;
};

/** The browser's tab on a big screen (owner 2026-12-27, idea 10): what is unread, whose post or profile is open, a red dot on
 *  its icon, and the computer's own notices while the app isn't being looked at. Draws nothing. */
const BrowserTab: React.FC<{ name: string; onOpenNotification: (n: Notification) => void; onOpenMessages: () => void }> = ({ name, onOpenNotification, onOpenMessages }) => {
    // The numbers are asked for every minute also in the background.
    const hidden = useHidden();
    const { data: notifications = 0 } = useUnreadNotificationsQuery(true, hidden);
    const { data: messages = 0 } = useUnreadChatsQuery(true, hidden);
    const unread = notifications + messages;

    useEffect(() => { document.title = `${unread ? `(${unread > 99 ? '99+' : unread}) ` : ''}${name ? `${name} · ` : ''}${APP}`; }, [unread, name]);
    useEffect(() => { document.querySelector('link[rel="icon"]')?.setAttribute('href', unread ? '/favicon-unread.svg' : '/favicon.svg'); }, [unread]);
    useEffect(() => () => { document.title = APP; document.querySelector('link[rel="icon"]')?.setAttribute('href', '/favicon.svg'); }, []);

    // One notice for each thing that arrived since the last time.
    const on = useSystemNotices();
    const since = useRef({ notifications: Date.now(), messages: Date.now() });
    const open = useRef({ onOpenNotification, onOpenMessages });
    open.current = { onOpenNotification, onOpenMessages };
    const before = useRef({ notifications, messages });
    useEffect(() => {
        const more = notifications > before.current.notifications;
        before.current.notifications = notifications;
        if (!more || !on || document.hasFocus()) return;
        getNotifications().then(({ notifications: list }) => {
            const news = list.filter((n) => !n.isRead && wordsOf(n) && Date.parse(n.indexedAt ?? '') > since.current.notifications);
            if (!news.length) return;
            since.current.notifications = Math.max(...news.map((n) => Date.parse(n.indexedAt!)));
            if (news.length > MOST) { showSystemNotice(`${news.length} new notifications`, { tag: 'notifications', onClick: () => open.current.onOpenNotification(news[0]) }); return; }
            for (const n of news.reverse()) showSystemNotice(wordsOf(n)!, { body: n.text, icon: n.user.avatarUrl, tag: n.id, onClick: () => open.current.onOpenNotification(n) });
        }).catch(() => { /* next time */ });
    }, [notifications, on]);
    useEffect(() => {
        const more = messages > before.current.messages;
        before.current.messages = messages;
        if (!more || !on || document.hasFocus()) return;
        getConversations().then(({ conversations }) => {
            const news = conversations.filter((c) => c.unreadCount > 0 && !c.muted && c.status !== 'request' && !c.lastMessageMine && Date.parse(c.lastMessageDate ?? '') > since.current.messages);
            if (!news.length) return;
            since.current.messages = Math.max(...news.map((c) => Date.parse(c.lastMessageDate!)));
            for (const c of news.slice(0, MOST)) showSystemNotice(c.peer.displayName || c.peer.handle, { body: c.lastMessageBy ? `${c.lastMessageBy}: ${c.lastMessage}` : c.lastMessage, icon: c.peer.avatarUrl, tag: `chat:${c.id}`, onClick: () => open.current.onOpenMessages() });
        }).catch(() => { /* next time */ });
    }, [messages, on]);
    return null;
};
export default BrowserTab;
