import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useBackState, useBackOverlay } from '../hooks/useBackState';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { Icons } from '../constants';
import { getConversations, getChatMessages, sendChatMessage, updateReadStatus, startConversation, markConversationRead, setConversationMuted, leaveConversation, setMessageReaction } from '../services/atp';
import ChatView from './ChatView';
import { useAppStore } from '../store/useAppStore';
import { ConversationFilter, ConversationFilterSegment, ConversationGroups, DeleteConversationSheet } from './ConversationList';
import { Conversation, ChatMessage, User, Post } from '../types';
import NotificationButton from './NotificationButton';
import EmojiDrawer from './EmojiDrawer';

interface ActivityTabProps {
    startChatWithUser?: User | null;
    onChatStarted?: () => void;
    onChatOpen?: (isOpen: boolean) => void;
    onUserInfoClick?: (user: User) => void;
    isAuthenticated?: boolean;
    onChatConvoChange?: (convo: Conversation | null) => void;
    activeConvoOverride?: Conversation | null;
}

const ActivityTab: React.FC<ActivityTabProps> = ({
    startChatWithUser,
    onChatStarted,
    onChatOpen,
    onUserInfoClick,
    isAuthenticated,
    onChatConvoChange,
    activeConvoOverride
}) => {
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeConvo, setActiveConvo] = useState<Conversation | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [inputText, setInputText] = useState('');
    const [sending, setSending] = useState(false);
    const [isInitializingChat, setIsInitializingChat] = useState(false);
    const [initializationError, setInitializationError] = useState<string | null>(null);
    const [isEmojiDrawerOpen, setIsEmojiDrawerOpen] = useState(false);
    const [filter, setFilter] = useState<ConversationFilter>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
    const [listError, setListError] = useState<string | null>(null);

    // Pagination State
    const [cursor, setCursor] = useState<string | undefined>(undefined);
    const [isFetchingMore, setIsFetchingMore] = useState(false);

    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const listScrollRef = useRef<HTMLDivElement>(null);

    useBackState<any>('chat', {
        kind: 'overlay', tab: 2, key: activeConvo?.id ?? '', value: activeConvo,
        restore: (convo) => setActiveConvo(convo ?? null),
    });
    useBackOverlay('chatEmoji', isEmojiDrawerOpen, setIsEmojiDrawerOpen, { tab: 2 });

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
        onChatOpen?.(!!activeConvo);
        return () => onChatOpen?.(false);
    }, [activeConvo, onChatOpen]);

    // Handle Incoming Chat Request
    useEffect(() => {
        const initChat = async () => {
            if (startChatWithUser) {
                if (isInitializingChat) return;
                setIsInitializingChat(true);
                setInitializationError(null);

                // 1. Try Local Lookup FIRST
                const existing = conversations.find(c => c.peer.id === startChatWithUser.id);

                if (existing) {
                    setActiveConvo(existing);
                    setIsInitializingChat(false);
                    if (onChatStarted) onChatStarted();
                } else {
                    // 2. Fetch or Create via API
                    try {
                        const newConvo = await startConversation(startChatWithUser.id);
                        if (newConvo) {
                            setActiveConvo(newConvo);
                            setConversations(prev => {
                                if (prev.find(c => c.id === newConvo.id)) return prev;
                                return [newConvo, ...prev];
                            });
                        } else {
                            throw new Error("Unable to open conversation.");
                        }
                    } catch (e: any) {
                        console.error("Failed to start chat", e);
                        setInitializationError(e.message || "Failed to start chat");
                        setTimeout(() => {
                            setInitializationError(null);
                        }, 3000);
                    } finally {
                        setIsInitializingChat(false);
                        if (onChatStarted) onChatStarted();
                    }
                }
            }
        };

        initChat();
    }, [startChatWithUser, conversations]);

    // Load Conversations List (Initial 10)
    const loadConvos = async () => {
        if (isLoading) return;
        setIsLoading(true);
        try {
            // Load 10 initially as requested
            const { conversations: newConvos, cursor: newCursor } = await getConversations(undefined, 10);
            setConversations(newConvos);
            setCursor(newCursor);
        } catch (e) {
            console.error("Failed to load conversations list", e);
        } finally {
            setIsLoading(false);
        }
    };

    const { pullY, isRefreshing, pullTransition, pullHandlers } = useGestures(loadConvos, listScrollRef);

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

    const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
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

    // Load Chat Messages
    useEffect(() => {
        if (activeConvo) {
            const fetchMessages = async () => {
                const msgs = await getChatMessages(activeConvo.id);
                setMessages(msgs);
                if (activeConvo.unreadCount > 0) {
                    updateReadStatus(activeConvo.id);
                }
            };
            fetchMessages();

            pollingRef.current = setInterval(async () => {
                const msgs = await getChatMessages(activeConvo.id);
                setMessages(msgs);
            }, 3000);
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
            await sendChatMessage(activeConvo.id, inputText);
            setInputText('');
            const msgs = await getChatMessages(activeConvo.id);
            setMessages(msgs);
        } catch (e) {
            console.error("Failed to send", e);
        } finally {
            setSending(false);
        }
    };

    const { setViewingQuotedPost } = useAppStore();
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

    const showListError = (message: string) => {
        setListError(message);
        setTimeout(() => setListError(null), 3000);
    };
    const patchConvo = (id: string, patch: Partial<Conversation>) =>
        setConversations(prev => prev.map(c => (c.id === id ? { ...c, ...patch } : c)));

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
        try { await leaveConversation(convo.id); }
        catch (e) { console.error('Failed to delete', e); setConversations(before); showListError("Couldn't delete it"); }
    };
    const cancelDelete = useCallback(() => setDeleteTarget(null), []);

    const requests = conversations.filter(c => c.status === 'request');
    const accepted = conversations.filter(c => c.status !== 'request');
    const unreadCount = accepted.filter(c => c.unreadCount > 0).length;
    const query = searchQuery.trim().toLowerCase();
    const visibleConversations = (filter === 'requests' ? requests : filter === 'unread' ? accepted.filter(c => c.unreadCount > 0) : accepted)
        .filter(c => !query || [c.peer.displayName, c.peer.handle, c.lastMessage].some(v => (v || '').toLowerCase().includes(query)));

    // Loading Overlay
    if (isInitializingChat) {
        return (
            <div className="absolute inset-0 z-[100] bg-black flex items-center justify-center flex-col animate-fade-in">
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
        );
    }

    // --- RENDER CHAT DETAIL VIEW --- (design "final": components/ChatView.tsx)
    if (activeConvo) {
        return (
            <ChatView
                convo={activeConvo}
                messages={messages}
                inputText={inputText}
                onInputChange={setInputText}
                onSend={handleSendMessage}
                sending={sending}
                onBack={() => onChatConvoChange?.(null)}
                onPeerClick={() => onUserInfoClick?.(activeConvo.peer)}
                onAttach={() => document.getElementById('chat-attachment')?.click()}
                onOpenEmoji={() => setIsEmojiDrawerOpen(true)}
                isEmojiOpen={isEmojiDrawerOpen}
                onReact={handleReact}
                onOpenPost={handleOpenPost}
            >
                <input type="file" id="chat-attachment" className="hidden" accept="image/*,video/*" multiple onChange={(e) => { e.target.value = '' }} />
                <EmojiDrawer
                    isOpen={isEmojiDrawerOpen}
                    onClose={() => setIsEmojiDrawerOpen(false)}
                    onSelectEmoji={(emoji) => setInputText(prev => prev + emoji)}
                />
            </ChatView>
        );
    }

    // --- RENDER CONVERSATION LIST ---
    // Design "final" (docs/design/messages): the Settings glass, a soft blue glow at the top.
    return (
        <div className="w-full h-full bg-black text-white overflow-hidden flex flex-col relative">
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120% 50% at 50% -10%, rgba(59,130,246,0.16), transparent 60%)' }} />
            {/* Header on the top grid: menu (x=12) and bell are global; the title at x=72,
                compose 48 px left of the bell. */}
            <div className="relative pl-[72px] pr-[60px] flex items-start justify-between pt-[7px] z-30 h-[52px] shrink-0">
                <div className="h-[40px] flex items-center">
                    <h1 className="text-[22px] font-black tracking-tighter">Messages</h1>
                </div>
                <button aria-label="New message" className="w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-colors shadow-2xl">
                    <Icons.SquarePen size={20} />
                </button>
            </div>

            <div className="flex-1 min-h-0 relative flex flex-col">
            <RefreshIndicator pullY={pullY} isRefreshing={isRefreshing} />
            <div
                ref={listScrollRef}
                onScroll={handleListScroll}
                className="flex-1 overflow-y-auto no-scrollbar pb-32 px-3"
                style={{ transform: pullY > 0 ? `translateY(${pullY}px)` : undefined, transition: pullTransition ?? 'none' }}
                {...pullHandlers}
            >
                <div className="pt-2">
                    <ConversationFilterSegment value={filter} onChange={setFilter} unread={unreadCount} requests={requests.length} />
                </div>

                {/* Search: filters the loaded conversations by name, handle or last message */}
                <div className="mt-2.5 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:bg-white/10 transition-colors">
                    <Icons.Search size={16} className="text-gray-500 flex-shrink-0" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search messages..."
                        className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200"
                    />
                </div>

                {isLoading && conversations.length === 0 ? (
                    <div className="py-20 flex justify-center">
                        <Icons.Loader2 className="animate-spin text-blue-500" size={24} />
                    </div>
                ) : visibleConversations.length > 0 ? (
                    <>
                        <ConversationGroups
                            conversations={visibleConversations}
                            onOpen={setActiveConvo}
                            onMarkRead={handleMarkRead}
                            onToggleMute={handleToggleMute}
                            onDelete={setDeleteTarget}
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

            {listError && (
                <div role="alert" className="absolute left-1/2 -translate-x-1/2 bottom-[80px] z-40 px-4 h-[36px] rounded-full bg-[#0a0a0a]/85 backdrop-blur-2xl border border-white/10 text-[13px] font-semibold text-white flex items-center whitespace-nowrap">
                    {listError}
                </div>
            )}

            <DeleteConversationSheet convo={deleteTarget} onCancel={cancelDelete} onConfirm={handleConfirmDelete} />
        </div>
    );
};

export default React.memo(ActivityTab);
