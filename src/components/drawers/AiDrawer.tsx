import React from 'react';
import { SheetGrip } from '../shared/SheetGrip';
import { Icons, type IconType } from '../../constants';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { useTargetSheet } from '../../hooks/useTargetSheet';
import type { AiAnswer } from '../../services/aiMarks';

/*
 * Why a post has the "AI" tag, or what "Check for AI" found (owner 2027-01-01, docs/design/feed/ai-labels-details.png and
 * ai-check.png). It never says that something is real: most AI pictures lose their mark before they are posted.
 */
type Line = { icon: IconType; name: string; value: string };
type Words = { icon: IconType; violet: boolean; title: string; text: string; lines: Line[]; foot: string };

const pictures = (n: number) => `${n} ${n === 1 ? 'picture' : 'pictures'}`;

const wordsFor = ({ sign, claim, files = 1, marked = 0 }: AiAnswer): Words => {
    if (sign?.by === 'mark') {
        const date = sign.date ? new Date(sign.date) : null;
        return {
            icon: Icons.ShieldCheck, violet: true,
            title: sign.parts ? 'Parts made with AI' : 'Made with AI',
            text: sign.parts ? 'The file carries a signed mark that says AI was used in parts of it, and the signature is valid. It doesn’t say which parts.'
                : 'The file carries a signed mark from the tool that made it, and the signature is valid.',
            lines: [
                ...(sign.tool ? [{ icon: Icons.Sparkles, name: 'Made with', value: sign.tool }] : []),
                ...(sign.signer ? [{ icon: Icons.BadgeCheck, name: 'Signed by', value: sign.signer }] : []),
                ...(date && !isNaN(date.getTime()) ? [{ icon: Icons.CalendarDays, name: 'Date', value: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }] : []),
                ...(files > 1 && marked ? [{ icon: Icons.Images, name: 'With the mark', value: `${marked} of ${pictures(files)}` }] : []),
            ],
            foot: 'Read from the original file (Content Credentials).',
        };
    }
    if (sign) {
        return {
            icon: Icons.User, violet: true, title: 'The author says it’s AI',
            text: 'The author tagged this post as made with AI. It is their word, not a proof from the file.',
            lines: [{ icon: Icons.Hash, name: 'Tag in the post', value: `#${sign.tag}` }],
            foot: 'Nothing else was used to decide this.',
        };
    }
    const checked: Line[] = files > 1 ? [{ icon: Icons.Images, name: 'Checked', value: pictures(files) }] : [];
    if (claim) {
        return {
            icon: Icons.CircleHelp, violet: false, title: 'It says AI, without proof',
            text: 'A note in the file says it was made with AI, but it has no signature we can confirm. Anyone could have written it, so the post gets no tag.',
            lines: checked, foot: 'Read from the original file.',
        };
    }
    return {
        icon: Icons.ScanSearch, violet: false, title: 'No sign of AI found',
        text: 'That doesn’t mean it’s real. Most AI pictures and videos lose their mark before they are posted.',
        lines: [...checked, { icon: Icons.Minus, name: 'Signed mark in the file', value: 'None' }, { icon: Icons.Minus, name: 'What the author says', value: 'No AI hashtag' }],
        foot: 'SkyReels never guesses from how a picture looks.',
    };
};

const AiDrawer: React.FC = () => {
    const { setAiAnswer } = useStoreSetters();
    const { aiAnswer } = useUIState();
    const close = () => setAiAnswer(null);
    const { shown, isAnimating, sheetRef } = useTargetSheet('ai', aiAnswer, close);
    if (!shown) return null;
    const { icon: Icon, violet, title, text, lines, foot } = wordsFor(shown);

    return (
        <div className="sheet-place absolute inset-0 z-[955] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label={title}
                data-ai-drawer
                className={`sheet w-full md:max-w-md rounded-t-[28px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <SheetGrip space={14} />
                <div className="px-5 pt-5 desk:pt-1.5" style={{ paddingBottom: 'calc(20px + var(--sab))' }}>
                    <div className="flex items-center gap-3">
                        <span className={`w-11 h-11 shrink-0 rounded-full border flex items-center justify-center ${violet ? 'bg-violet-500/20 border-violet-300/30 text-violet-200' : 'bg-white/10 border-white/10 text-white'}`}><Icon size={21} /></span>
                        <h3 className="text-[18px] leading-tight font-black tracking-tight text-white">{title}</h3>
                    </div>
                    <p className="mt-3 text-[13px] leading-[19px] text-zinc-300">{text}</p>
                    {lines.length > 0 && (
                        <dl className="mt-4 rounded-2xl bg-white/5 border border-white/5 divide-y divide-white/5">
                            {lines.map(({ icon: LineIcon, name, value }) => (
                                <div key={name} className="flex items-center gap-3 px-4 py-2.5">
                                    <LineIcon size={16} className="shrink-0 text-zinc-400" />
                                    <div className="min-w-0">
                                        <dt className="text-[11px] leading-[14px] text-zinc-400">{name}</dt>
                                        <dd className="text-[13px] leading-[18px] font-semibold text-white break-words">{value}</dd>
                                    </div>
                                </div>
                            ))}
                        </dl>
                    )}
                    <p className="mt-4 text-[11.5px] leading-[16px] text-zinc-500">{foot}</p>
                </div>
            </div>
        </div>
    );
};

export default AiDrawer;
