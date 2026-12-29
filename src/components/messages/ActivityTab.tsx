import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, useImperativeHandle } from 'react';
import { openTranslation } from '../../utils/translate';
import { notify } from '../../services/notices';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../hooks/useQueries';
import { createPortal, flushSync } from 'react-dom';
import { TAB_SWIPE_SETTLE_MS } from '../../config';
import { animateValue, type SwipeDirection, type SubTabSwipe } from '../../hooks/useTabSwipe';
import type { DockLevels } from '../../utils/dockTap';
import { useBackState, useBackOverlay } from '../../hooks/useBackState';
import { useBigScreen, useDesktop } from '../../utils/desktop';
import { OpenAtSideButton } from '../app/PagePlace';
import { SplitColumns } from '../desktop/Columns';
import { useGestures } from '../../hooks/useGestures';
import { RefreshIndicator } from '../shared/RefreshIndicator';
import { Icons } from '../../constants';
import { countUnread, getConversations, getChatMessages, sendChatMessage, updateReadStatus, startConversation, markConversationRead, setConversationMuted, leaveConversation, acceptConversation, setMessageReaction, deleteMessageForMe } from '../../services/chat';
import MessageMenu, { MessageMenuTarget } from './MessageMenu';
import ChatView from './ChatView';
import { useStoreSetters } from '../../store/useAppStore';
import { ConversationFilter, ConversationFilterSegment, ConversationGroups, DeleteConversationSheet, RequestCards } from './ConversationList';
import NewMessageDrawer from './NewMessageDrawer';
import GroupDrawer from './GroupDrawer';
import { getConversation, groupErrorText, leaveGroup } from '../../services/groupChats';
import { blockUser } from '../../services/atp';
import { Conversation, ChatMessage, User, Post, ErrorLike } from '../../types';
import { lazyOnOpen } from '../../utils/lazyOnOpen';
const EmojiDrawer = lazyOnOpen(() => import('../drawers/EmojiDrawer'));

/** Why Bluesky didn't open a chat, in words (its errors are technical). */
const startChatErrorText = (e: unknown) => {
    const text = String((e as ErrorLike)?.message ?? '');
    if (/follow/i.test(text)) return 'They only take messages from people they follow';
    if (/disabled|not accept|none/i.test(text)) return "They don't take messages";
    if (/block/i.test(text)) return "You can't message this account";
    return "Couldn't open the chat";
};

/** Waits between automatic retries of the conversation list. */
const LOAD_RETRY_DELAYS_MS = [1000, 3000, 6000];
/** Coming back to Messages reloads the list when it is older than this. */
const RELOAD_AFTER_MS = 60_000;

/** Horizontal swipes between the inboxes (All → Unread → Requests), like Explore's sections. */
export interface MessagesSwipeHandle {
    subTabMover: (direction: SwipeDirection) => SubTabSwipe;
    /** Tapping Messages in the dock again (with no chat open): closes the
     *  search first (true), otherwise `dock` takes over (utils/dockTap.ts). */
    popState: () => boolean;
    dock: DockLevels;
}
const INBOXES: ConversationFilter[] = ['all', 'unread', 'requests'];

interface ActivityTabProps {
    swipeRef?: React.Ref<MessagesSwipeHandle>;
    startChatWithUser?: User | null;
    onChatStarted?: () => void;
    onChatOpenChange?: (isOpen: boolean) => void;
    onUserClick?: (user: User) => void;
    isAuthenticated?: boolean;
    onChatConvoChange?: (convo: Conversation | null) => void;
    activeConvoOverride?: Conversation | null;
    /** Big screens: Messages becomes a column at the right. */
    onOpenAtSide?: () => void;
}

const ActivityTab: React.FC<ActivityTabProps> = ({
    swipeRef,
    startChatWithUser,
    onChatStarted,
    onChatOpenChange,
    onUserClick,
    isAuthenticated,
    onChatConvoChange,
    activeConvoOverride,
    onOpenAtSide
}) => {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeConvo, setActiveConvo] = useState<Conversation | null>(null);
    const desktop = useDesktop();
    const bigScreen = useBigScreen();
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [inputText, setInputText] = useState('');
    const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
    const [sending, setSending] = useState(false);
    const [isInitializingChat, setIsInitializingChat] = useState(false);
    /** The open chat as the list knows it now (its name, whether it is closed, muted…). */
    const openConvo = activeConvo && (conversations.find(c => c.id === activeConvo.id) ?? activeConvo);
    const [initializationError, setInitializationError] = useState<string | null>(null);
    const [isEmojiDrawerOpen, setIsEmojiDrawerOpen] = useState(false);
    const [filter, setFilter] = useState<ConversationFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');
    // Search opens a field in the header; closing it clears what was typed.
    const [isSearchOpen, setIsSearchOpenRaw] = useState(false);
    const searchInputRef = useRef<HTMLInputElement>(null);
    const setIsSearchOpen = useCallback((open: boolean) => {
        setIsSearchOpenRaw(open);
        if (!open) setSearchQuery('');
    }, []);
    useEffect(() => { if (isSearchOpen) searchInputRef.current?.focus(); }, [isSearchOpen]);
    const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
    const [listError, setListError] = useState<string | null>(null);
    /** Someone picked in "New message": opened like a profile's Message button. */
    const [pickedUser, setPickedUser] = useState<User | null>(null);
    const requestedUser = startChatWithUser ?? pickedUser;
    const { setViewingQuotedPost, setReportTarget } = useStoreSetters();

    // Pagination State
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [isFetchingMore, setIsFetchingMore] = useState(false);

    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const listScrollRef = useRef<HTMLDivElement>(null);
    /** Set below, once `useGestures` exists. */
    const refreshFromDockRef = useRef<() => unknown>(() => {});

    useBackState('chat', {
        kind: 'overlay', tab: 2, key: activeConvo?.id ?? '', value: activeConvo,
        restore: (convo) => setActiveConvo(convo ?? null),
    });
    useBackOverlay('chatEmoji', isEmojiDrawerOpen, setIsEmojiDrawerOpen, { tab: 2 });
    useBackOverlay('messagesSearch', isSearchOpen, setIsSearchOpen, { tab: 2 });
    // Another inbox than All is one step: back returns to All (owner 2026-12-20).
    useBackState<ConversationFilter>('messagesInbox', {
        kind: 'overlay', tab: 2, key: filter === INBOXES[0] ? '' : 'away', value: filter,
        restore: (inbox) => setFilter(inbox ?? INBOXES[0]),
    });

    // Only the shown inbox exists: it slides out and the next one slides in (like the profile's tabs).
    const listContentRef = useRef<HTMLDivElement>(null);
    useImperativeHandle(swipeRef, () => ({
        subTabMover: (direction) => {
            const el = listContentRef.current;
            if (!el || isSearchOpen) return null;
            const target = INBOXES.indexOf(filter) + direction;
            if (target < 0 || target >= INBOXES.length) return 'edge';
            const width = el.clientWidth;
            const place = (x: number) => {
                el.style.transform = x ? `translateX(${x}px)` : '';
                el.style.opacity = x ? String(1 - Math.min(Math.abs(x) / width, 1) * 0.6) : '';
            };
            return {
                move: (dx) => place(-direction * Math.min(dx, width)),
                settle: (go) => {
                    const from = parseFloat(el.style.transform.replace('translateX(', '')) || 0;
                    if (!go) { animateValue(from, 0, TAB_SWIPE_SETTLE_MS, place); return; }
                    animateValue(from, -direction * width, TAB_SWIPE_SETTLE_MS / 2, place, () => {
                        flushSync(() => setFilter(INBOXES[target]));
                        animateValue(direction * width * 0.35, 0, TAB_SWIPE_SETTLE_MS, place);
                    });
                },
            };
        },
        popState: () => {
            if (!isSearchOpen) return false;
            setIsSearchOpen(false);
            return true;
        },
        dock: {
            tab: () => filter,
            isAtTop: () => (listScrollRef.current?.scrollTop ?? 0) <= 0,
            scrollToTop: () => listScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
            refresh: () => { refreshFromDockRef.current(); },
            goFirstTab: () => {
                if (filter === INBOXES[0]) return false;
                setFilter(INBOXES[0]);
                return true;
            },
        },
    }), [filter, isSearchOpen, setIsSearchOpen]);

    // Sync active convo state with parent (App.tsx)
    useEffect(() => {
        onChatConvoChange?.(activeConvo);
    }, [activeConvo, onChatConvoChange]);

    useEffect(() => {
        if (activeConvoOverride !== undefined) {
            setActiveConvo(activeConvoOverride);
        }
    }, [activeConvoOverride]);

    // Notify parent about chat state changes
    useEffect(() => {
        onChatOpenChange?.(!!activeConvo);
        return () => onChatOpenChange?.(false);
    }, [activeConvo, onChatOpenChange]);

    // Handle Incoming Chat Request (a profile's Message button, or "New message")
    useEffect(() => {
        const initChat = async () => {
            const startChatWithUser = requestedUser;
            if (startChatWithUser) {
                if (isInitializingChat) return;
                setIsInitializingChat(true);
                setInitializationError(null);

                // 1. Try Local Lookup FIRST
                const existing = conversations.find(c => c.peer.id === startChatWithUser.id);

                if (existing) {
                    setActiveConvo(existing);
                    setIsInitializingChat(false);
                    setPickedUser(null); onChatStarted?.();
                } else {
                    // 2. Fetch or Create via API
                    try {
                        const newConvo = await startConversation(startChatWithUser.id);
                        setActiveConvo(newConvo);
                        setConversations(prev => {
                            if (prev.find(c => c.id === newConvo.id)) return prev;
                            return [newConvo, ...prev];
                        });
                    } catch (e) {
                        // Shown on the list (the "Opening chat" screen closes right away).
                        console.error("Failed to start chat", e);
                        showListError(startChatErrorText(e), 4500);
                    } finally {
                        setIsInitializingChat(false);
                        setPickedUser(null); onChatStarted?.();
                    }
                }
            }
        };

        initChat();
    }, [requestedUser, conversations]);

    // Load the conversation list. Bluesky's chat service sometimes fails for a
    // moment (e.g. right after the app starts): retry a few times on our own, then
    // show "Couldn't load" with a button, never an empty list that looks real.
    const loadingRef = useRef(false);
    const lastLoadedAt = useRef(0);
    const [loadFailed, setLoadFailed] = useState(false);
    const loadConvos = async () => {
        if (loadingRef.current) return;
        loadingRef.current = true;
        setIsLoading(true);
        try {
            for (let attempt = 0; ; attempt++) {
                try {
                    const { conversations: newConvos, cursor: newCursor } = await getConversations(undefined, 20);
                    setConversations(newConvos);
                    setCursor(newCursor);
                    setLoadFailed(false);
                    lastLoadedAt.current = Date.now();
                    return;
                } catch (e) {
                    console.error("Failed to load conversations list", e);
                    if (attempt >= LOAD_RETRY_DELAYS_MS.length) { setLoadFailed(true); return; }
                    await new Promise(resolve => setTimeout(resolve, LOAD_RETRY_DELAYS_MS[attempt]));
                }
            }
        } finally {
            loadingRef.current = false;
            setIsLoading(false);
        }
    };

    const { pull, isRefreshing, pullTransform, pullTransitionCss, pullTarget, pullHandlers, refresh: refreshFromDock } = useGestures(loadConvos, listScrollRef);
    refreshFromDockRef.current = refreshFromDock;

    // Load More Conversations
    const handleLoadMore = async () => {
        if (isFetchingMore || !cursor) return;
        setIsFetchingMore(true);
        try {
            const { conversations: moreConvos, cursor: nextCursor } = await getConversations(cursor, 15);
            setConversations(prev => [...prev, ...moreConvos]);
            setCursor(nextCursor);
        } catch (e) {
            console.error("Failed to load more conversations", e);
        } finally {
            setIsFetchingMore(false);
        }
    };

    const [isListScrolled, setIsListScrolled] = useState(false);
    // The list is made again after a chat, and may start at its top.
    useLayoutEffect(() => { setIsListScrolled((listScrollRef.current?.scrollTop ?? 0) > 2); }, [openConvo?.id, isInitializingChat, filter]);
    const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        setIsListScrolled(scrollTop > 2);
        if (scrollHeight - scrollTop - clientHeight < 300) {
            handleLoadMore();
        }
    };

    // Initial Load on Mount or Auth State Change
    useEffect(() => {
        if (isAuthenticated !== false) { // Load if true or undefined (fallback)
            loadConvos();
        }
    }, [isAuthenticated]);

    // Leaving a chat: refresh the list (last message, unread).
    const hadChatOpen = useRef(false);
    useEffect(() => {
        if (hadChatOpen.current && !activeConvo) loadConvos();
        hadChatOpen.current = !!activeConvo;
    }, [activeConvo]);

    // Coming back to Messages: reload if the last load failed or is a minute old.
    const rootRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = rootRef.current;
        if (!el || typeof IntersectionObserver === 'undefined' || isAuthenticated === false) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && Date.now() - lastLoadedAt.current > RELOAD_AFTER_MS) loadConvos();
        }, { threshold: 0.6 });
        observer.observe(el);
        return () => observer.disconnect();
    }, [isAuthenticated, activeConvo]);

    // Another conversation right after one (big screens have the list beside the chat): nothing of the last one stays,
    // neither its messages nor the words being written to them.
    const openConvoId = useRef<string | undefined>(undefined);
    useLayoutEffect(() => {
        const before = openConvoId.current;
        openConvoId.current = activeConvo?.id;
        if (before !== activeConvo?.id) setReplyingTo(null);
        if (before && activeConvo && before !== activeConvo.id) { setMessages([]); setInputText(''); setMenuTarget(null); setReactingTo(null); }
    }, [activeConvo]);

    // Load Chat Messages
    useEffect(() => {
        if (activeConvo) {
            // A failed refresh keeps what is on screen (the next one tries again).
            // A message arriving while the chat is open is read already: tell Bluesky, so the dock's dot stays off.
            let lastId: string | undefined;
            const fetchMessages = async () => {
                if (document.hidden && lastId !== undefined) return;
                try {
                    const list = await getChatMessages(activeConvo.id);
                    if (openConvoId.current !== activeConvo.id) return;
                    // Asked every 3 s: the same answer doesn't draw the chat again.
                    setMessages((shown) => JSON.stringify(shown) === JSON.stringify(list) ? shown : list);
                    const newest = list[list.length - 1];
                    const isNew = lastId !== undefined && !!newest && newest.id !== lastId;
                    if (isNew && !newest.isSelf) updateReadStatus(activeConvo.id);
                    // Something happened in the group (a new name, someone left, it was closed): look at it again.
                    if (activeConvo.group && (lastId === undefined || (isNew && newest.notice))) refreshConvo(activeConvo.id);
                    lastId = newest?.id ?? '';
                }
                catch (e) { console.error('Failed to load messages', e); }
            };
            fetchMessages();
            if (activeConvo.unreadCount > 0) {
                updateReadStatus(activeConvo.id);
                patchConvo(activeConvo.id, { unreadCount: 0 });
            }

            pollingRef.current = setInterval(fetchMessages, 3000);
        } else {
            setMessages([]);
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
        }

        return () => {
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
        };
    }, [activeConvo]);

    const handleSendMessage = async () => {
        if (!inputText.trim() || !activeConvo) return;
        setSending(true);
        try {
            await sendChatMessage(activeConvo.id, inputText, replyingTo?.id);
            if (openConvoId.current !== activeConvo.id) return;
            setInputText('');
            setReplyingTo(null);
            const list = await getChatMessages(activeConvo.id);
            if (openConvoId.current === activeConvo.id) setMessages(list);
        } catch (e) {
            console.error("Failed to send", e);
            notify(groupErrorText(e, "Couldn't send it"), 'CircleAlert');
            if (activeConvo.group) refreshConvo(activeConvo.id);
        } finally {
            setSending(false);
        }
    };

    const handleOpenPost = useCallback((post: Post) => setViewingQuotedPost(post), [setViewingQuotedPost]);

    // ❤️ (double tap) and other reactions: shown at once, undone if Bluesky refuses.
    const handleReact = useCallback(async (message: ChatMessage, value: string) => {
        if (!activeConvo) return;
        const has = !!message.reactions?.some(r => r.mine && r.value === value);
        const update = (on: boolean) => setMessages(prev => prev.map(m => m.id !== message.id ? m : {
            ...m,
            reactions: on
                ? [...(m.reactions ?? []), { value, mine: true }]
                : (m.reactions ?? []).filter(r => !(r.mine && r.value === value)),
        }));
        update(!has);
        try { await setMessageReaction(activeConvo.id, message.id, value, !has); }
        catch (e) { console.error('Failed to react', e); update(has); }
    }, [activeConvo]);

    // Long press on a message: reactions + menu (components/messages/MessageMenu.tsx).
    const [menuTarget, setMenuTarget] = useState<MessageMenuTarget | null>(null);
    /** The emoji drawer's pick goes to this message as a reaction (from "+"), else into the text. */
    const [reactingTo, setReactingTo] = useState<ChatMessage | null>(null);
    const showChatNotice = useCallback((text: string) => notify(text), []);
    const handleLongPress = useCallback((message: ChatMessage, element: HTMLElement) => setMenuTarget({ message, element }), []);
    const closeMenu = useCallback(() => setMenuTarget(null), []);
    const handleMoreReactions = useCallback((message: ChatMessage) => {
        setMenuTarget(null);
        setReactingTo(message);
        setIsEmojiDrawerOpen(true);
    }, []);
    const cancelReply = useCallback(() => setReplyingTo(null), []);
    const canWrite = !openConvo?.group || (!openConvo.group.closed && openConvo.status !== 'request');
    const handleCopy = useCallback(async (message: ChatMessage) => {
        try { await navigator.clipboard.writeText(message.text); showChatNotice('Copied'); }
        catch { showChatNotice("Couldn't copy it"); }
    }, [showChatNotice]);
    const handleTranslate = useCallback((message: ChatMessage) => {
        openTranslation(message.text);
    }, []);
    const handleDeleteMessage = useCallback(async (message: ChatMessage) => {
        if (!activeConvo) return;
        let before: ChatMessage[] = [];
        setMessages(prev => { before = prev; return prev.filter(m => m.id !== message.id); });
        try { await deleteMessageForMe(activeConvo.id, message.id); showChatNotice('Deleted for you'); }
        catch (e) { console.error('Failed to delete message', e); setMessages(before); showChatNotice("Couldn't delete it"); }
    }, [activeConvo, showChatNotice]);
    const handleReportMessage = useCallback((message: ChatMessage) => {
        if (!activeConvo) return;
        const peer = message.sender.user ?? activeConvo.peer;
        setReportTarget({
            kind: 'message',
            subject: { kind: 'message', did: message.sender.did, convoId: activeConvo.id, messageId: message.id },
            preview: { name: peer.displayName || peer.handle, avatarUrl: peer.avatarUrl, text: message.text },
        });
    }, [activeConvo, setReportTarget]);
    // "Report" in a conversation's swipe actions: the peer's last message when there is one
    // (a message report carries the conversation to the moderators), else the account.
    const handleReportConversation = useCallback((convo: Conversation) => {
        const peer = convo.peer;
        if (convo.group) {
            // A whole group is reported in its owner's name, like Bluesky's app does.
            const { owner, addedBy, people, memberCount } = convo.group;
            const answersForIt = owner ?? addedBy ?? people[0];
            if (!answersForIt) return;
            setReportTarget({
                kind: 'message', title: 'Report group',
                subject: { kind: 'conversation', did: answersForIt.id, convoId: convo.id },
                preview: { name: peer.displayName, avatarUrl: peer.avatarUrl, text: `Group · ${memberCount} people` },
            });
            return;
        }
        const preview = { name: peer.displayName || peer.handle, avatarUrl: peer.avatarUrl, text: convo.lastMessage };
        if (convo.lastMessageId && !convo.lastMessageMine) {
            setReportTarget({
                kind: 'message', title: 'Report conversation',
                subject: { kind: 'message', did: peer.id, convoId: convo.id, messageId: convo.lastMessageId },
                preview,
            });
        } else {
            setReportTarget({ kind: 'account', title: 'Report conversation', subject: { kind: 'account', did: peer.id }, preview });
        }
    }, [setReportTarget]);
    useEffect(() => { if (!activeConvo) { setMenuTarget(null); setReactingTo(null); } }, [activeConvo]);
    useEffect(() => { if (!isEmojiDrawerOpen) setReactingTo(null); }, [isEmojiDrawerOpen]);

    const showListError = (message: string, ms = 3000) => {
        // An open chat covers the list on a phone.
        if (activeConvo && !desktop) { notify(message, 'CircleAlert'); return; }
        setListError(message);
        setTimeout(() => setListError(null), ms);
    };
    const patchConvo = (id: string, patch: Partial<Conversation>) =>
        setConversations(prev => prev.map(c => (c.id === id ? { ...c, ...patch } : c)));

    const refreshConvo = async (id: string) => {
        try { const { group, peer, status } = await getConversation(id); patchConvo(id, { group, peer, status }); }
        catch (e) { console.error('Failed to look at the group again', e); }
    };

    const handleMarkRead = async (convo: Conversation) => {
        patchConvo(convo.id, { unreadCount: 0 });
        try { await markConversationRead(convo.id); }
        catch (e) { console.error('Failed to mark read', e); patchConvo(convo.id, { unreadCount: convo.unreadCount }); showListError("Couldn't mark it as read"); }
    };
    const handleToggleMute = async (convo: Conversation) => {
        patchConvo(convo.id, { muted: !convo.muted });
        try { await setConversationMuted(convo.id, !convo.muted); }
        catch (e) { console.error('Failed to mute', e); patchConvo(convo.id, { muted: convo.muted }); showListError(convo.muted ? "Couldn't unmute it" : "Couldn't mute it"); }
    };
    const handleConfirmDelete = async (convo: Conversation) => {
        setDeleteTarget(null);
        const before = conversations;
        setConversations(prev => prev.filter(c => c.id !== convo.id));
        setGroupId(null);
        try {
            await (convo.group ? leaveGroup(convo) : leaveConversation(convo.id));
            // Only now: closing the chat asks for the list again, and it must come without it.
            if (activeConvo?.id === convo.id) onChatConvoChange?.(null);
        }
        catch (e) {
            console.error('Failed to delete', e);
            setConversations(before);
            showListError(convo.group ? groupErrorText(e, "Couldn't leave the group") : "Couldn't delete it");
        }
    };
    /** The group whose drawer is open. */
    const [groupId, setGroupId] = useState<string | null>(null);
    const closeGroup = useCallback(() => setGroupId(null), []);
    const shownGroup = groupId ? conversations.find(c => c.id === groupId) ?? (openConvo?.id === groupId ? openConvo : null) : null;
    const cancelDelete = useCallback(() => setDeleteTarget(null), []);

    // Requests: Accept moves it to All; Block blocks the account and removes the request.
    const [blockTarget, setBlockTarget] = useState<Conversation | null>(null);
    const cancelBlock = useCallback(() => setBlockTarget(null), []);
    const handleAccept = async (convo: Conversation) => {
        patchConvo(convo.id, { status: 'accepted' });
        try { await acceptConversation(convo.id); }
        catch (e) { console.error('Failed to accept', e); patchConvo(convo.id, { status: convo.status }); showListError("Couldn't accept it"); }
    };
    const handleConfirmBlock = async (convo: Conversation) => {
        setBlockTarget(null);
        const before = conversations;
        setConversations(prev => prev.filter(c => c.id !== convo.id));
        try {
            if (!(await blockUser(convo.peer.id))) throw new Error('Block failed');
            await leaveConversation(convo.id);
        } catch (e) { console.error('Failed to block', e); setConversations(before); showListError("Couldn't block them"); }
    };

    // "New message": pick someone → their chat (the existing one, or a new one).
    const [isNewMessageOpen, setIsNewMessageOpen] = useState(false);
    const closeNewMessage = useCallback(() => setIsNewMessageOpen(false), []);
    const handleGroupCreated = useCallback((convo: Conversation) => {
        setConversations(prev => [convo, ...prev.filter(c => c.id !== convo.id)]);
        setActiveConvo(convo);
    }, []);
    const frequentPeople = conversations.filter(c => c.status !== 'request' && !c.group).map(c => c.peer);

    // The dock's red dot and the menu's badge follow what this list knows at once (when it holds every
    // conversation), then ask Bluesky again a few seconds later, once it has the read.
    const queryClient = useQueryClient();
    const unreadHere = countUnread(conversations);
    useEffect(() => {
        if (!lastLoadedAt.current) return;
        if (!cursor) queryClient.setQueriesData({ queryKey: queryKeys.unreadChats() }, unreadHere);
        const t = setTimeout(() => queryClient.invalidateQueries({ queryKey: queryKeys.unreadChats() }), 3000);
        return () => clearTimeout(t);
    }, [unreadHere, conversations]);

    const requests = conversations.filter(c => c.status === 'request');
    const accepted = conversations.filter(c => c.status !== 'request');
    const unreadCount = accepted.filter(c => c.unreadCount > 0).length;
    const query = searchQuery.trim().toLowerCase();
    const visibleConversations = (filter === 'requests' ? requests : filter === 'unread' ? accepted.filter(c => c.unreadCount > 0) : accepted)
        .filter(c => !query || [c.peer.displayName, c.peer.handle, c.lastMessage].some(v => (v || '').toLowerCase().includes(query)));


    // Loading Overlay
    const opening = isInitializingChat ? (
            <div className="absolute inset-0 z-[100] bg-black column-clear flex items-center justify-center flex-col animate-fade-in">
                {initializationError ? (
                    <>
                        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-4 border border-red-500/20">
                            <Icons.UserX size={32} className="text-red-500" />
                        </div>
                        <p className="text-white font-bold text-sm tracking-wide">{initializationError}</p>
                    </>
                ) : (
                    <>
                        <Icons.Loader2 size={32} className="animate-spin text-blue-500 mb-4" />
                        <p className="text-white font-bold text-sm tracking-widest uppercase">Opening Chat...</p>
                    </>
                )}
            </div>
    ) : null;

    // --- RENDER CHAT DETAIL VIEW --- (design "final": components/messages/ChatView.tsx)
    const chat = openConvo ? (
            <ChatView
                key={openConvo.id}
                convo={openConvo}
                messages={messages}
                inputText={inputText}
                onInputChange={setInputText}
                onSend={handleSendMessage}
                sending={sending}
                replyingTo={replyingTo}
                onCancelReply={cancelReply}
                onBack={() => onChatConvoChange?.(null)}
                onPeerClick={() => (openConvo.group ? setGroupId(openConvo.id) : onUserClick?.(openConvo.peer))}
                onUserClick={(user) => onUserClick?.(user)}
                onJoin={() => handleAccept(openConvo)}
                onDecline={() => setDeleteTarget(openConvo)}
                onOpenEmoji={() => setIsEmojiDrawerOpen(true)}
                isEmojiOpen={isEmojiDrawerOpen}
                onReact={handleReact}
                onOpenPost={handleOpenPost}
                onLongPress={handleLongPress}
            >
                <MessageMenu
                    target={menuTarget}
                    onClose={closeMenu}
                    onReact={handleReact}
                    onMoreReactions={handleMoreReactions}
                    onReply={canWrite ? setReplyingTo : undefined}
                    onCopy={handleCopy}
                    onTranslate={handleTranslate}
                    onDelete={handleDeleteMessage}
                    onReport={handleReportMessage}
                />
                {/* Over the whole app (like in the post composer), not inside the Messages
                    page, where the top buttons and the dock were drawn over it. */}
                {createPortal(
                    <div className="fixed inset-0 z-[300] pointer-events-none">
                        <EmojiDrawer
                            isOpen={isEmojiDrawerOpen}
                            onClose={() => setIsEmojiDrawerOpen(false)}
                            onSelectEmoji={(emoji: string) => {
                                if (reactingTo) { handleReact(reactingTo, emoji); setIsEmojiDrawerOpen(false); }
                                else setInputText(prev => prev + emoji);
                            }}
                        />
                    </div>,
                    document.body,
                )}
            </ChatView>
    ) : null;
    // Over the list and over an open chat alike.
    const overlays = (
        <>
            <GroupDrawer
                convo={shownGroup}
                onClose={closeGroup}
                onConvoChange={patchConvo}
                onToggleMute={handleToggleMute}
                onLeave={setDeleteTarget}
                onReport={(c) => { closeGroup(); handleReportConversation(c); }}
                onUserClick={(user) => { closeGroup(); onUserClick?.(user); }}
                isCovered={!!deleteTarget}
            />
            <DeleteConversationSheet convo={deleteTarget} onCancel={cancelDelete} onConfirm={handleConfirmDelete} />
        </>
    );
    if (!desktop && (opening || chat)) return <>{opening || chat}{overlays}</>;

    // --- RENDER CONVERSATION LIST ---
    // Design "final" (docs/history/design/messages): the Settings glass, a soft blue glow at the top.
    const list = (
        <div ref={rootRef} className="w-full h-full bg-black desk:bg-transparent column-clear text-white overflow-hidden flex flex-col relative">
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120% 50% at 50% -10%, rgba(59,130,246,0.16), transparent 60%)' }} />
            {/* Header on the top grid (design "H4 · A", owner 2026-12-05): menu (x=12) and
                bell are global; "New message" next to the menu, search next to the bell,
                the inbox pill centred on the screen. Search opens a field between the two. */}
            <div className="absolute top-0 inset-x-0 desk:relative h-[calc(52px+var(--sat))] shrink-0 z-30">
                {!bigScreen && <div aria-hidden="true" data-tabs-glow className={`absolute inset-x-0 top-0 h-[calc(110px+var(--sat))] pointer-events-none transition-opacity duration-300 ${isListScrolled ? 'opacity-0' : 'opacity-100'}`}
                    style={{ background: 'radial-gradient(190px 74px at 50% calc(27px + var(--sat)), rgba(59,130,246,0.38), rgba(59,130,246,0.14) 45%, transparent)' }} />}
                {/* Phones: once scrolled, the conversations go under it behind frosted glass; before, only the blue glow (owner 2026-12-29). */}
                {!bigScreen && <div aria-hidden="true" data-bar-glass="messages" data-bar-edge="on" className={`absolute inset-0 pointer-events-none ${isListScrolled ? 'opacity-100' : 'opacity-0'}`} />}
                <h1 className="sr-only">Messages</h1>
                <button aria-label="New message" onClick={() => setIsNewMessageOpen(true)} className="absolute top-[calc(7px+var(--sat))] left-[60px] desk:left-3 w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-colors shadow-2xl">
                    <Icons.SquarePen size={20} />
                </button>
                {isSearchOpen ? (
                    <div className="absolute top-[calc(7px+var(--sat))] left-[108px] right-[108px] desk:left-[60px] desk:right-[60px] h-[40px] px-3 flex items-center gap-2 bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full">
                        <Icons.Search size={16} className="text-gray-500 flex-shrink-0" />
                        <input
                            ref={searchInputRef}
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search messages..."
                            className="bg-transparent text-[13px] font-bold w-full min-w-0 focus:outline-none placeholder-gray-500 text-white"
                        />
                    </div>
                ) : (
                    <div data-pill-area className="absolute top-[calc(7px+var(--sat))] left-0 right-0 flex justify-center pointer-events-none">
                        <div className="pointer-events-auto">
                            <ConversationFilterSegment value={filter} onChange={setFilter} unread={unreadCount} requests={requests.length} />
                        </div>
                    </div>
                )}
                <button
                    aria-label={isSearchOpen ? 'Close search' : 'Search messages'}
                    onClick={() => setIsSearchOpen(!isSearchOpen)}
                    className="absolute top-[calc(7px+var(--sat))] right-[60px] desk:right-3 w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-colors shadow-2xl"
                >
                    {isSearchOpen ? <Icons.X size={20} /> : <Icons.Search size={20} />}
                </button>
            </div>

            <div className="flex-1 min-h-0 relative flex flex-col">
            {/* Like Feeds / Trends (owner 2026-12-10): the moving layer starts at the screen's top, behind the
                header, so its edge keeps the header's height of room above the first conversation. */}
            <RefreshIndicator pull={pull} isRefreshing={isRefreshing} top={bigScreen ? 'calc(-52px - var(--sat))' : 0} pillFrom={52} className="z-20" />
            <div
                ref={listScrollRef}
                onScroll={handleListScroll}
                className="flex-1 overflow-y-auto no-scrollbar pt-[calc(52px+var(--sat))] scroll-pt-[calc(60px+var(--sat))] desk:pt-0 desk:scroll-pt-0 pb-32 px-3"
                style={{ transform: pullTransform(), transition: pullTransitionCss }}
                {...pullTarget}
                {...pullHandlers}
            >
                <div ref={listContentRef}>
                {isLoading && conversations.length === 0 ? (
                    <div className="py-20 flex justify-center">
                        <Icons.Loader2 className="animate-spin text-blue-500" size={24} />
                    </div>
                ) : loadFailed && conversations.length === 0 ? (
                    <div className="py-20 text-center flex flex-col items-center">
                        <Icons.WifiOff size={36} className="mb-3 text-gray-500" />
                        <p className="text-sm font-bold text-gray-300">Couldn't load your messages</p>
                        <button onClick={loadConvos} className="mt-4 px-5 h-[38px] rounded-full bg-white/10 border border-white/10 text-[13px] font-bold text-white active:scale-95 transition-transform">
                            Try again
                        </button>
                    </div>
                ) : filter === 'requests' && visibleConversations.length > 0 ? (
                    <RequestCards
                        requests={visibleConversations}
                        onOpen={setActiveConvo}
                        onAccept={handleAccept}
                        onDelete={setDeleteTarget}
                        onBlock={setBlockTarget}
                        onReport={handleReportConversation}
                    />
                ) : visibleConversations.length > 0 ? (
                    <>
                        <ConversationGroups
                            conversations={visibleConversations}
                            activeId={desktop ? activeConvo?.id : undefined}
                            onOpen={setActiveConvo}
                            onMarkRead={handleMarkRead}
                            onToggleMute={handleToggleMute}
                            onDelete={setDeleteTarget}
                            onOpenProfile={(c) => (c.group ? setGroupId(c.id) : onUserClick?.(c.peer))}
                            onBlock={setBlockTarget}
                            onReport={handleReportConversation}
                        />
                        {isFetchingMore && (
                            <div className="py-6 flex justify-center">
                                <Icons.Loader2 className="animate-spin text-gray-500" size={18} />
                            </div>
                        )}
                    </>
                ) : (
                    <div className="py-20 text-center flex flex-col items-center opacity-40">
                        <Icons.MessageCircle size={40} className="mb-4 text-gray-500" />
                        <p className="text-sm font-bold text-gray-400">
                            {query ? 'No matches' : filter === 'unread' ? 'All caught up' : filter === 'requests' ? 'No message requests' : 'No messages yet'}
                        </p>
                        {!query && filter === 'all' && <p className="text-xs text-gray-600 mt-1">Start a chat with someone!</p>}
                    </div>
                )}
                </div>
            </div>
            </div>

            {listError && (
                <div role="alert" className="absolute left-1/2 -translate-x-1/2 bottom-[80px] z-40 px-4 h-[36px] rounded-full bg-[#0a0a0a]/85 backdrop-blur-2xl border border-white/10 text-[13px] font-semibold text-white flex items-center whitespace-nowrap">
                    {listError}
                </div>
            )}

            <DeleteConversationSheet convo={blockTarget} onCancel={cancelBlock} onConfirm={handleConfirmBlock} block />
            <NewMessageDrawer isOpen={isNewMessageOpen} onClose={closeNewMessage} frequent={frequentPeople} onPick={setPickedUser} onGroupCreated={handleGroupCreated} />
        </div>
    );
    if (!desktop) return <>{list}{overlays}</>;
    // A big screen: the conversations and the open chat side by side (docs/specs/desktop.md).
    return (
        <div data-messages-panels className="relative w-full h-full">
            {overlays}
            {onOpenAtSide && <OpenAtSideButton onClick={onOpenAtSide} className="!absolute top-[calc(7px+var(--sat))] right-3 z-[203]" />}
            <SplitColumns
                id="messages" label="Resize the conversations" sized="first" initial={348} min={240} rest={300} className="h-full"
                columnClass="relative h-full overflow-hidden rounded-[28px] border border-white/10 desk-glass"
                first={list}
                second={opening || chat || (
                    <div data-no-chat className="h-full flex flex-col items-center justify-center gap-3 opacity-40">
                        <Icons.MessageCircle size={40} className="text-gray-500" />
                        <p className="text-sm font-bold text-gray-400">Choose a conversation</p>
                    </div>
                )}
            />
        </div>
    );
};

export default React.memo(ActivityTab);
