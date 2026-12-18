import React from 'react';
import { Icons } from '../constants';
import { ActionButton } from './ActionButton';
import { Post } from '../types';

interface PostActionsProps {
    activePost: Post;
    shouldHideOverlay: boolean;
    isStoryMode: boolean;
    liked: boolean;
    likesCount: number;
    reposted: boolean;
    repostsCount: number;
    onContextMenuClick: (post: Post) => void;
    handleToggleLike: () => void;
    handleToggleRepost: () => void;
    onCommentClick: (post: Post) => void;
    onShareClick: (post: Post) => void;
    bottomOffset?: number;
}

export const PostActions: React.FC<PostActionsProps> = React.memo(({
    activePost,
    shouldHideOverlay,
    isStoryMode,
    liked,
    likesCount,
    reposted,
    repostsCount,
    onContextMenuClick,
    handleToggleLike,
    handleToggleRepost,
    onCommentClick,
    onShareClick,
    bottomOffset = 0,
}) => {
    const count = `text-[10px] font-bold leading-none pt-0.5 text-white drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.9)]`;
    return (
        <div className="absolute right-[10px] bottom-0 flex flex-col justify-end items-center w-[44px] flex-shrink-0 pointer-events-none" style={{ paddingBottom: `${16 + bottomOffset}px` }}>
            <div className={`flex flex-col items-center relative mb-0.5 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                <button aria-label="More options" onClick={(e) => { e.stopPropagation(); onContextMenuClick(activePost); }} className="w-11 h-11 flex items-center justify-center transition-transform active:scale-90 text-white"><span data-more-pill className="w-[34px] h-[22px] rounded-full flex items-center justify-center bg-black/20 border border-white/20 backdrop-blur-lg"><span className="flex filter drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]"><Icons.MoreHorizontal size={18} /></span></span></button>
            </div>
            <div className={`flex flex-col items-center gap-0.5 mb-1 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                <ActionButton onClick={handleToggleLike} active={liked} color="red" disabled={shouldHideOverlay}><Icons.Heart filled={liked} size={22} /></ActionButton>
                <span className={count}>{likesCount || 0}</span>
            </div>
            {!isStoryMode && (
                <div className={`flex flex-col items-center gap-0.5 mb-1 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                    <ActionButton onClick={() => onCommentClick(activePost)} disabled={shouldHideOverlay}><Icons.MessageCircle size={20} /></ActionButton>
                    <span className={count}>{activePost.commentsCount || 0}</span>
                </div>
            )}
            <div className={`flex flex-col items-center gap-0.5 mb-1 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                <ActionButton onClick={handleToggleRepost} active={reposted} color="green" disabled={shouldHideOverlay}><Icons.Repeat size={20} className={reposted ? "text-emerald-400" : ""} /></ActionButton>
                <span className={count}>{repostsCount || 0}</span>
            </div>
            <div className={`flex flex-col items-center gap-1 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                <ActionButton label="Share" onClick={() => onShareClick(activePost)} disabled={shouldHideOverlay}><Icons.Share2 size={19} /></ActionButton>
            </div>
        </div>
    );
});
