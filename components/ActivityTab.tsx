import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useBackState, useBackOverlay } from '../hooks/useBackState';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { Icons } from '../constants';
import { getConversations, getChatMessages, sendChatMessage, updateReadStatus, startConversation, markConversationRead, setConversationMuted, leaveConversation } from '../services/atp';
import { ConversationFilter, ConversationFilterSegment, ConversationGroups, DeleteConversationSheet } from './ConversationList';
import { Conversation, ChatMessage, User } from '../types';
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

    const messagesEndRef = useRef<HTMLDivElement>(null);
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

    // Auto-scroll vertically only
    useEffect(() => {
        if (messagesEndRef.current) {
            const container = messagesEndRef.current.parentElement;
            if (container) {
                container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
            }
        }
    }, [messages]);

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

    // --- RENDER CHAT DETAIL VIEW ---
    // Using fixed with max-w-md mx-auto to respect UI limits
    if (activeConvo) {
        return (
            <div className="w-full h-full bg-black text-white flex flex-col pt-[52px] relative z-[200]">
                {/* Chat header, on the top grid (CLAUDE.md → Top controls layer): the
                    global menu (x=12) and bell (right edge) stay visible over it; the
                    back button sits next to the menu with the same style. */}
                <div className="absolute top-0 left-0 right-0 z-[200] h-[52px] pl-[60px] pr-[60px] flex items-start pt-[7px] w-full pointer-events-auto bg-black border-b border-white/5">
                    <button aria-label="Back" onClick={() => onChatConvoChange?.(null)} className="h-[40px] w-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl shrink-0">
                        <Icons.ChevronLeft size={20} />
                    </button>

                    <div className="h-[40px] ml-2 flex items-center gap-2 min-w-0 flex-1 cursor-pointer active:opacity-70 transition-opacity" onClick={() => onUserInfoClick?.(activeConvo.peer)}>
                        <img src={activeConvo.peer.avatarUrl} className="w-[34px] h-[34px] rounded-full bg-gray-800 object-cover border border-white/15 shrink-0" alt="" />
                        <div className="flex flex-col min-w-0 justify-center">
                            <span className="text-[13px] font-bold leading-tight text-white truncate">{activeConvo.peer.displayName || activeConvo.peer.handle}</span>
                            <span className="text-[10px] text-blue-400 font-mono leading-none truncate">@{activeConvo.peer.handle.split('.')[0]}</span>
                        </div>
                    </div>
                </div>

                {/* Messages Area — fills available space between header and input */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3 bg-[#0a0a0a]">
                    {messages.length === 0 && (
                        <div className="flex flex-col items-center justify-center h-full opacity-30 gap-3">
                            <Icons.MessageCircle size={36} className="text-gray-500" />
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">No messages yet</p>
                        </div>
                    )}
                    {messages.map((msg) => {
                        const isSelf = msg.isSelf;
                        return (
                            <div key={msg.id} className={`flex ${isSelf ? 'justify-end' : 'justify-start'}`}>
                                <div
                                    className={`max-w-[75%] px-4 py-2.5 text-sm leading-snug break-words shadow-sm ${isSelf
                                        ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm'
                                        : 'bg-[#1f1f1f] text-gray-100 rounded-2xl rounded-tl-sm border border-white/5'
                                        }`}
                                >
                                    {msg.text}
                                </div>
                            </div>
                        );
                    })}
                    <div ref={messagesEndRef} />
                </div>

                {/* Input Area — flush with the bottom dock */}
                <div className="bg-black/95 backdrop-blur-xl border-t border-white/5 px-3 py-2 shrink-0 relative z-[201]">
                    <input type="file" id="chat-attachment" className="hidden" accept="image/*,video/*" multiple onChange={(e) => { e.target.value = '' }} />
                    <div className="flex items-end gap-1 bg-[#1a1a1a] rounded-[24px] pl-1 pr-2 py-1.5 border border-white/10 focus-within:border-blue-500/50 transition-colors">
                        <button onClick={() => document.getElementById('chat-attachment')?.click()} className="w-8 h-8 rounded-full bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white flex items-center justify-center shrink-0 mb-0.5 transition-colors" title="Attach Media">
                            <Icons.Paperclip size={16} />
                        </button>
                        <button onClick={() => document.getElementById('chat-attachment')?.click()} className="w-8 h-8 rounded-full bg-transparent text-gray-400 hover:bg-white/5 hover:text-white flex items-center justify-center shrink-0 mb-0.5 transition-colors" title="GIFs">
                            <Icons.Image size={18} />
                        </button>
                        <button 
                            onClick={() => setIsEmojiDrawerOpen(true)} 
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mb-0.5 transition-colors ${isEmojiDrawerOpen ? 'bg-yellow-500/20 text-yellow-300' : 'bg-transparent text-gray-400 hover:bg-white/5 hover:text-white'}`} 
                            title="Emoji"
                        >
                            <Icons.Smile size={18} />
                        </button>

                        <textarea
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSendMessage();
                                }
                            }}
                            placeholder="Message..."
                            className="flex-1 bg-transparent text-white text-sm max-h-32 min-h-[36px] py-2 focus:outline-none resize-none placeholder-gray-600 no-scrollbar"
                            rows={1}
                        />

                        {inputText.trim() ? (
                            <button
                                onClick={handleSendMessage}
                                disabled={sending}
                                className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 mb-0.5 active:scale-90 transition-transform shadow-lg shadow-blue-600/20"
                            >
                                {sending ? <Icons.Loader2 size={16} className="animate-spin" /> : <Icons.ArrowUp size={18} strokeWidth={3} />}
                            </button>
                        ) : (
                            <button className="w-8 h-8 rounded-full bg-white/5 text-gray-400 flex items-center justify-center shrink-0 mb-0.5">
                                <Icons.Mic size={18} />
                            </button>
                        )}
                    </div>
                </div>
                
                <EmojiDrawer 
                    isOpen={isEmojiDrawerOpen} 
                    onClose={() => setIsEmojiDrawerOpen(false)} 
                    onSelectEmoji={(emoji) => setInputText(prev => prev + emoji)} 
                />
            </div>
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
