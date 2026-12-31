import { revealRow } from '../../hooks/useTileReveal';
import { RowBoxes } from '../shared/TileBoxes';
import { SheetGrip } from '../shared/SheetGrip';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons, type IconType } from '../../constants';
import { Conversation, GroupInfo, GroupMember, User } from '../../types';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { agent } from '../../services/atp';
import {
    addToGroup, answerJoinRequest, editGroupLink, getGroupMembers, getJoinRequests, groupErrorText, groupLinkUrl, GROUP_NAME_MAX,
    markJoinRequestsRead, removeFromGroup, renameGroup, setGroupClosed, setGroupLinkOn,
} from '../../services/groupChats';
import { shortName } from '../../services/chatMappers';
import { notify } from '../../services/notices';
import { copyText } from '../../utils/share';
import GroupPicture from './GroupPicture';
import PeoplePicker from './PeoplePicker';

/*
 * A group chat's drawer (owner 2026-12-27, docs/history/design/messages-groups/3-group.png), opened from the name in
 * the chat's header: who is in it, mute, report, leave. Its owner also renames it, adds and removes people, answers
 * the requests to join, and handles the invite link and closing it.
 */

const Switch: React.FC<{ on: boolean }> = ({ on }) => (
    <span aria-hidden="true" className={`relative w-9 h-[22px] shrink-0 rounded-full transition-colors ${on ? 'bg-blue-500' : 'bg-white/15'}`}>
        <span className={`absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white transition-transform ${on ? 'translate-x-[14px]' : ''}`} />
    </span>
);

const Quick: React.FC<{ icon: IconType; label: string; danger?: boolean; onClick: () => void }> = ({ icon: Icon, label, danger, onClick }) => (
    <button onClick={onClick} className={`flex-1 h-[58px] rounded-[16px] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:bg-white/10 transition-colors ${danger ? 'text-red-400' : 'text-white'}`}>
        <Icon size={18} />{label}
    </button>
);

const Row: React.FC<{ icon?: IconType; label: string; caption?: string; on?: boolean; disabled?: boolean; onClick: () => void; children?: React.ReactNode }> = ({ icon: Icon, label, caption, on, disabled, onClick, children }) => (
    <button
        role={on === undefined ? undefined : 'switch'} aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick}
        className="w-full min-h-[52px] px-3.5 py-2 flex items-center gap-3 text-left active:bg-white/10 disabled:opacity-50 transition-colors"
    >
        <span className="w-5 flex justify-center text-gray-300 shrink-0">{Icon && <Icon size={16} />}</span>
        <span className="flex-1 min-w-0 leading-tight">
            <span className="block text-[13.5px] font-bold text-white">{label}</span>
            {caption && <span className="block mt-0.5 text-[11px] text-gray-500">{caption}</span>}
        </span>
        {children}
        {on !== undefined && <Switch on={on} />}
    </button>
);

const Tag: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <span className="h-[20px] px-2 rounded-full bg-white/10 text-[10px] font-bold text-gray-300 flex items-center shrink-0">{children}</span>
);

const Person: React.FC<{ user: User; caption?: string; onOpen: () => void; children?: React.ReactNode }> = ({ user, caption, onOpen, children }) => (
    <div ref={revealRow(`group:${user.id}`)} data-group-person={user.id} className="flex items-center gap-2 pr-3 min-h-[52px]">
        <button onClick={onOpen} aria-label={`Open ${user.displayName || user.handle}`} className="flex-1 min-w-0 pl-3 py-2 flex items-center gap-3 text-left active:opacity-70 transition-opacity">
            <img src={user.avatarUrl} alt="" className="w-[34px] h-[34px] rounded-full object-cover bg-gray-800 border border-white/10 shrink-0" />
            <span className="min-w-0 leading-tight">
                <span className="block text-[13.5px] font-bold text-white truncate">{user.displayName || user.handle}</span>
                <span className="block text-[11px] text-gray-500 truncate">@{user.handle}{caption}</span>
            </span>
        </button>
        {children}
    </div>
);

const LIST = 'rounded-[18px] bg-white/5 border border-white/10 divide-y divide-white/[0.06] overflow-hidden';
const TITLE = 'mt-5 mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-gray-500';
const Loading = () => <div className="flex flex-col gap-1"><RowBoxes count={5} className="h-14 rounded-[14px]" /></div>;
const Failed: React.FC<{ text: string; onRetry: () => void }> = ({ text, onRetry }) => (
    <div className="py-6 text-center text-[13px] text-gray-400">{text} <button onClick={onRetry} className="ml-1 font-bold text-blue-400">Try again</button></div>
);

const sinceText = (iso: string) => {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return ` · since ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}`;
};

type View = 'main' | 'add' | 'requests';

interface GroupDrawerProps {
    /** The group shown, or null when closed. */
    convo: Conversation | null;
    onClose: () => void;
    /** The group changed (its name, people, link…): the conversation as it is now. */
    onConvoChange: (id: string, patch: Partial<Conversation> & { group: GroupInfo }) => void;
    onToggleMute: (convo: Conversation) => void;
    onLeave: (convo: Conversation) => void;
    onReport: (convo: Conversation) => void;
    onUserClick: (user: User) => void;
    /** Something else is open over it and takes Escape. */
    isCovered: boolean;
}

const GroupDrawer: React.FC<GroupDrawerProps> = ({ convo, onClose, onConvoChange, onToggleMute, onLeave, onReport, onUserClick, isCovered }) => {
    const isOpen = !!convo;
    const [shown, setShown] = useState<Conversation | null>(convo);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<View>('main');
    const [members, setMembers] = useState<GroupMember[] | null>(null);
    const [membersFailed, setMembersFailed] = useState(false);
    const [requests, setRequests] = useState<User[] | null>(null);
    const [requestsFailed, setRequestsFailed] = useState(false);
    /** The name being written, or null. */
    const [name, setName] = useState<string | null>(null);
    const [askRemove, setAskRemove] = useState<string | null>(null);
    const [chosen, setChosen] = useState<User[]>([]);
    const [busy, setBusy] = useState(false);

    // While it slides away it keeps showing the group.
    useEffect(() => { if (convo) setShown(convo); }, [convo]);
    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => {
                setIsRendered(false); setView('main'); setMembers(null); setRequests(null); setName(null); setAskRemove(null); setChosen([]);
            }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);
    useBackOverlay('groupDetails', isOpen, (open) => { if (!open) onClose(); }, { tab: 2 });
    useBackOverlay('groupDetailsView', isOpen && view !== 'main', (open) => { if (!open) setView('main'); }, { tab: 2 });
    useEffect(() => {
        if (!isOpen || isCovered) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            if (name !== null) setName(null); else if (view !== 'main') setView('main'); else onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, isCovered, view, name, onClose]);

    const id = convo?.id;
    const loadMembers = useCallback(async () => {
        if (!id) return;
        setMembersFailed(false);
        try { setMembers(await getGroupMembers(id)); }
        catch (e) { console.error('Failed to load the group', e); setMembersFailed(true); }
    }, [id]);
    useEffect(() => { loadMembers(); }, [loadMembers]);
    const loadRequests = useCallback(async () => {
        if (!id) return;
        setRequestsFailed(false);
        try {
            setRequests(await getJoinRequests(id));
            markJoinRequestsRead(id).catch((e) => console.error('Failed to mark the requests read', e));
        } catch (e) { console.error('Failed to load the requests', e); setRequestsFailed(true); }
    }, [id]);
    useEffect(() => { if (view === 'requests') loadRequests(); }, [view, loadRequests]);

    if (!isRendered || !shown?.group) return null;
    const { group } = shown;
    const me = agent.did;
    const canManage = group.mine && !group.ended;
    const patch = (changes: Partial<GroupInfo>) => onConvoChange(shown.id, { group: { ...group, ...changes } });
    const take = (next: Conversation) => { if (next.group) onConvoChange(next.id, { group: next.group, peer: next.peer }); };
    /** One change at a time; says why when Bluesky refuses. */
    const run = async (action: () => Promise<void>, failed: string) => {
        if (busy) return false;
        setBusy(true);
        try { await action(); return true; }
        catch (e) { console.error(failed, e); notify(groupErrorText(e, failed), 'CircleAlert'); return false; }
        finally { setBusy(false); }
    };

    const saveName = async () => {
        const next = name?.trim();
        if (!next || next === group.name) { setName(null); return; }
        if (await run(async () => take(await renameGroup(shown.id, next)), "Couldn't change the name")) setName(null);
    };
    const add = async () => {
        if (!chosen.length) return;
        const ok = await run(async () => take(await addToGroup(shown.id, chosen.map((u) => u.id))), "Couldn't add them");
        if (!ok) return;
        notify(chosen.length === 1 ? 'Invitation sent' : `${chosen.length} invitations sent`);
        setChosen([]);
        setView('main');
        loadMembers();
    };
    const remove = async (user: User) => {
        setAskRemove(null);
        if (await run(async () => take(await removeFromGroup(shown.id, user.id)), "Couldn't remove them")) {
            setMembers((list) => list?.filter((m) => m.user.id !== user.id) ?? null);
        }
    };
    const answer = async (user: User, approve: boolean) => {
        const ok = await run(() => answerJoinRequest(shown.id, user.id, approve), approve ? "Couldn't let them in" : "Couldn't decline it");
        if (!ok) return;
        setRequests((list) => list?.filter((u) => u.id !== user.id) ?? null);
        patch({ joinRequests: Math.max(0, group.joinRequests - 1), memberCount: group.memberCount + (approve ? 1 : 0) });
        if (approve) loadMembers();
    };
    const link = group.link;
    const linkOn = !!link?.enabled;
    const toggleLink = () => run(async () => patch({ link: await setGroupLinkOn(shown.id, link, !linkOn) }), "Couldn't change the invite link");
    const editLink = (rules: { requireApproval?: boolean; followedOnly?: boolean }) =>
        run(async () => patch({ link: await editGroupLink(shown.id, { requireApproval: link!.requireApproval, followedOnly: link!.followedOnly, ...rules }) }), "Couldn't change the invite link");
    const copyLink = async () => {
        try { await copyText(groupLinkUrl(link!)); notify('Link copied'); } catch { notify("Couldn't copy the link", 'CircleAlert'); }
    };
    const toggleClosed = () => run(async () => take(await setGroupClosed(shown.id, !group.closed)), group.closed ? "Couldn't open the group" : "Couldn't close the group");

    const title = view === 'add' ? 'Add people' : 'Requests to join';
    return createPortal(
        <div className="sheet-place fixed inset-0 z-[180] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={sheetRef} role="dialog" aria-modal="true" aria-label={view === 'main' ? 'Group' : title}
                className={`sheet relative w-full md:max-w-md h-[85dvh] flex flex-col rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <SheetGrip space={14} />
                {view !== 'main' ? (
                    <div className="flex-1 min-h-0 flex flex-col px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
                        <div className="shrink-0 mb-3 flex items-center justify-between h-[36px]">
                            <div className="text-[18px] font-black text-white flex items-center gap-1">
                                <button aria-label="Back to the group" onClick={() => setView('main')} className="w-8 h-8 -ml-2 flex items-center justify-center rounded-full active:bg-white/10"><Icons.ChevronLeft size={22} /></button>
                                <h2>{title}</h2>
                            </div>
                            {view === 'add' && (
                                <button onClick={add} disabled={!chosen.length || busy} className="h-[30px] min-w-[60px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase tracking-wide flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all">
                                    {busy ? <Icons.Loader2 size={14} className="animate-spin" /> : 'Add'}
                                </button>
                            )}
                        </div>
                        {view === 'add' ? (
                            <PeoplePicker chosen={chosen} onChange={setChosen} inside={new Set(members?.map((m) => m.user.id))} room={Math.max(0, group.memberLimit - group.memberCount)} />
                        ) : requestsFailed ? <Failed text="Couldn't load them." onRetry={loadRequests} />
                            : !requests ? <Loading />
                                : !requests.length ? <p className="py-8 text-center text-[13px] text-gray-500">No one is waiting</p> : (
                                    <div className="min-h-0 overflow-y-auto no-scrollbar rounded-[18px]"><div className={LIST}>
                                        {requests.map((user) => (
                                            <Person key={user.id} user={user} onOpen={() => onUserClick(user)}>
                                                <button onClick={() => answer(user, false)} className="h-[32px] px-3 rounded-full bg-white/10 text-white text-[12px] font-bold shrink-0 active:scale-95 transition-transform">Decline</button>
                                                <button onClick={() => answer(user, true)} className="h-[32px] px-3 rounded-full bg-white text-black text-[12px] font-bold shrink-0 active:scale-95 transition-transform">Let in</button>
                                            </Person>
                                        ))}
                                    </div></div>
                                )}
                    </div>
                ) : (
                    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
                        <div className="flex flex-col items-center mt-4">
                            <GroupPicture people={group.people} size={76} />
                            {name !== null ? (
                                <form onSubmit={(e) => { e.preventDefault(); saveName(); }} className="mt-3 w-full h-[42px] rounded-[12px] bg-white/5 border border-blue-500/60 flex items-center gap-2 pl-3.5 pr-1.5">
                                    <input autoFocus aria-label="Group name" value={name} onChange={(e) => setName(e.target.value)} maxLength={GROUP_NAME_MAX} className="flex-1 min-w-0 bg-transparent text-[14px] text-white focus:outline-none" />
                                    <button type="button" aria-label="Cancel" onClick={() => setName(null)} className="w-8 h-8 flex items-center justify-center text-gray-400"><Icons.X size={16} /></button>
                                    <button type="submit" disabled={!name.trim() || busy} className="h-[30px] px-3 rounded-[9px] bg-white text-black text-[12px] font-bold disabled:opacity-40">Save</button>
                                </form>
                            ) : (
                                <h2 className="mt-3 max-w-full text-[18px] font-black text-white flex items-center gap-2">
                                    <span className="truncate">{group.name}</span>
                                    {canManage && !group.closed && <button aria-label="Change the name" onClick={() => setName(group.name)} className="w-[26px] h-[26px] rounded-full bg-white/10 text-gray-300 flex items-center justify-center shrink-0 active:scale-90 transition-transform"><Icons.Pencil size={12} /></button>}
                                </h2>
                            )}
                            <p className="mt-0.5 text-[12px] text-gray-500">{group.memberCount} {group.memberCount === 1 ? 'person' : 'people'}{sinceText(group.createdAt)}</p>
                        </div>
                        <div className="mt-4 flex gap-2">
                            {canManage && !group.closed && <Quick icon={Icons.UserPlus} label="Add" onClick={() => setView('add')} />}
                            <Quick icon={shown.muted ? Icons.BellOff : Icons.Bell} label={shown.muted ? 'Unmute' : 'Mute'} onClick={() => onToggleMute(shown)} />
                            {!group.mine && <Quick icon={Icons.Flag} label="Report" danger onClick={() => onReport(shown)} />}
                            <Quick icon={Icons.LogOut} label="Leave" danger onClick={() => onLeave(shown)} />
                        </div>
                        {canManage && (
                            <div className={`mt-4 ${LIST}`}>
                                {(linkOn || group.joinRequests > 0) && (
                                    <Row icon={Icons.UserCheck} label="Requests to join" caption="People who used the link" onClick={() => setView('requests')}>
                                        {group.joinRequests > 0 && <span data-join-requests className="h-[20px] min-w-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black text-white flex items-center justify-center">{group.joinRequests > 20 ? '20+' : group.joinRequests}</span>}
                                        <Icons.ChevronRight size={16} className="text-gray-500" />
                                    </Row>
                                )}
                                {!group.closed && <Row icon={Icons.Link} label="Invite link" on={linkOn} disabled={busy} onClick={toggleLink}
                                    caption={!linkOn ? 'Off' : `${link!.followedOnly ? 'People you follow' : 'Anyone'} · ${link!.requireApproval ? 'you approve each person' : 'they join at once'}`} />}
                                {!group.closed && linkOn && (
                                    <>
                                        <Row label="Copy the link" caption={groupLinkUrl(link!).replace('https://', '')} onClick={copyLink}><Icons.Copy size={15} className="text-gray-400" /></Row>
                                        <Row label="Only people I follow" on={link!.followedOnly} disabled={busy} onClick={() => editLink({ followedOnly: !link!.followedOnly })} />
                                        <Row label="I approve each person" on={link!.requireApproval} disabled={busy} onClick={() => editLink({ requireApproval: !link!.requireApproval })} />
                                    </>
                                )}
                                <Row icon={Icons.Lock} label="Close the group" on={group.closed} disabled={busy || group.closedByModerators} onClick={toggleClosed}
                                    caption={group.closedByModerators ? 'Closed by the moderators' : 'Nobody can write; messages stay'} />
                            </div>
                        )}
                        <h3 className={TITLE}>People · {group.memberCount}</h3>
                        {membersFailed ? <Failed text="Couldn't load them." onRetry={loadMembers} /> : !members ? <Loading /> : (
                            <div className={LIST}>
                                {members.map(({ user, isOwner, addedBy }) => {
                                    const self = user.id === me;
                                    return (
                                        <Person key={user.id} user={user} onOpen={() => onUserClick(user)} caption={addedBy && !self && addedBy.id !== me ? ` · added by ${shortName(addedBy)}` : undefined}>
                                            {isOwner || self ? <Tag>{isOwner && self ? 'Owner · you' : isOwner ? 'Owner' : 'You'}</Tag>
                                                : !canManage ? null
                                                    : askRemove === user.id ? (
                                                        <>
                                                            <button onClick={() => setAskRemove(null)} className="h-[30px] px-2.5 rounded-full bg-white/10 text-white text-[12px] font-bold shrink-0">Cancel</button>
                                                            <button onClick={() => remove(user)} className="h-[30px] px-2.5 rounded-full bg-red-500 text-white text-[12px] font-bold shrink-0">Remove</button>
                                                        </>
                                                    ) : <button aria-label={`Options for ${user.displayName || user.handle}`} onClick={() => setAskRemove(user.id)} className="w-8 h-8 flex items-center justify-center text-gray-500 shrink-0"><Icons.Ellipsis size={17} /></button>}
                                        </Person>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};
export default GroupDrawer;
