import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SheetGrip } from '../shared/SheetGrip';
import { Icons, type IconType } from '../../constants';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { useTargetSheet } from '../../hooks/useTargetSheet';
import type { AiAnswer, AiGuessOffer } from '../../services/aiMarks';
import { guessAi, MOMENTS, type Guess, type GuessLevel, type GuessStep } from '../../services/aiGuess';

/*
 * Why a post has the "AI" tag, or what "Check for AI" found (owner 2027-01-01, docs/design/feed/ai-labels-details.png and
 * ai-check.png). It never says that something is real: most AI pictures lose their mark before they are posted. Whatever
 * was found, the picture itself can be looked at too (services/aiGuess.ts; "B" of ai-estimate-answers.png): an estimate, drawn
 * with a dashed line so that it never looks like a proof.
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
        foot: 'Read from the original file.',
    };
};

/** What the estimate says. */
const GUESSES: Record<GuessLevel, { title: string; text: string; foot: string }> = {
    none: { title: 'No sign of AI found', text: 'That doesn’t mean it’s real: the estimate misses a lot of what AI makes.', foot: 'Estimated on this device.' },
    some: {
        title: 'Some signs of AI', text: 'It has things in common with what AI makes, but so does some art made by people. Don’t take it as a yes.',
        foot: 'It is often wrong, above all with digital art. Only you see this: the post gets no tag.',
    },
    strong: {
        title: 'Looks made with AI', text: 'Nothing proves it, but it looks very much like what AI makes.',
        foot: 'It can be wrong, above all with digital art made by people. Only you see this: the post gets no tag.',
    },
};
const LEVELS: [GuessLevel, string][] = [['none', 'Nothing clear'], ['some', 'Some signs'], ['strong', 'Strong signs']];
/** What is known apart from the estimate. */
const knownOf = ({ sign, claim }: AiAnswer): Line[] => sign?.by === 'mark'
    ? [{ icon: Icons.ShieldCheck, name: 'Signed mark in the file', value: `${sign.parts ? 'Parts made with AI' : 'Made with AI'}${sign.tool ? ` · ${sign.tool}` : ''}` }]
    : [
        claim ? { icon: Icons.CircleHelp, name: 'A note in the file', value: 'Says AI, without a signature' } : { icon: Icons.Minus, name: 'Signed mark in the file', value: 'None' },
        sign ? { icon: Icons.Hash, name: 'What the author says', value: `#${sign.tag}` } : { icon: Icons.Minus, name: 'What the author says', value: 'No AI hashtag' },
    ];
/** The estimate's words for something that already says it is AI: they never take it back. */
const guessWords = (level: GuessLevel, { sign, claim }: AiAnswer, what: string) => {
    if (!sign && !claim) return GUESSES[level];
    const stands = sign?.by === 'mark' ? 'The signed mark is still the proof.' : sign ? 'The author still says it’s AI.' : 'The note in the file still says AI.';
    return {
        title: level === 'none' ? `Nothing clear in the ${what}` : GUESSES[level].title,
        text: level === 'none' ? `The estimate misses a lot of what AI makes. ${stands}`
            : level === 'some' ? `It has things in common with what AI makes, but so does some art made by people. ${stands}`
                : `It looks very much like what AI makes, ${sign?.by === 'mark' ? 'as the signed mark says' : sign ? 'as the author says' : 'as the note in the file says'}.`,
        foot: sign ? 'Estimated on this device. Only you see this: the post keeps its tag as it was.' : GUESSES[level].foot,
    };
};

const Head: React.FC<{ icon: IconType; tint: string; title: string; estimate?: boolean }> = ({ icon: Icon, tint, title, estimate }) => (
    <div className="flex items-center gap-3">
        <span className={`w-11 h-11 shrink-0 rounded-full border flex items-center justify-center ${tint}`}><Icon size={21} /></span>
        <h3 className="flex-1 min-w-0 text-[18px] leading-tight font-black tracking-tight text-white">{title}</h3>
        {estimate && <span data-ai-estimate className="shrink-0 h-[22px] px-2.5 rounded-full border border-dashed border-violet-300/50 text-violet-200 text-[11px] font-bold flex items-center">Estimate</span>}
    </div>
);
const VIOLET = 'bg-violet-500/20 border-violet-300/30 text-violet-200', GREY = 'bg-white/10 border-white/10 text-white', DASHED = 'bg-violet-500/5 border-dashed border-violet-300/50 text-violet-200';
const Text: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="mt-3 text-[13px] leading-[19px] text-zinc-300">{children}</p>;
const Foot: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="mt-4 text-[11.5px] leading-[16px] text-zinc-500">{children}</p>;
const Lines: React.FC<{ lines: Line[] }> = ({ lines }) => lines.length > 0 && (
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
);

const GuessBody: React.FC<{ answer: AiAnswer; offer: AiGuessOffer; onClose: () => void }> = ({ answer, offer, onClose }) => {
    // Something already says AI: first what it is, and the estimate only if asked for (owner 2027-01-01).
    const hasReason = !!(answer.sign || answer.claim), known = knownOf(answer);
    const { files } = offer, now = offer.now && !hasReason, many = files.length > 1, isVideo = files[0].video;
    const what = isVideo ? 'video' : many ? 'pictures' : 'picture', of = isVideo ? MOMENTS : files.length;
    const [step, setStep] = useState<GuessStep | null>(now ? { doing: 'look', picture: 1, of } : null);
    const [guess, setGuess] = useState<Guess | null>(null);
    const [hasFailed, setHasFailed] = useState(false);
    const running = useRef<AbortController>(undefined);
    const look = useCallback(() => {
        running.current?.abort();
        const run = running.current = new AbortController();
        setHasFailed(false);
        setStep({ doing: 'look', picture: 1, of });
        guessAi(files, (s) => { if (!run.signal.aborted) setStep(s); }, run.signal)
            .then((g) => { if (!run.signal.aborted) setGuess(g); })
            .catch((e) => { if (!run.signal.aborted) { console.error('AI estimate failed', e); setHasFailed(true); setStep(null); } });
    }, [files, of]);
    useEffect(() => {
        if (now) look();
        return () => running.current?.abort();
    }, [now, look]);

    if (guess) {
        const { title, text, foot } = guessWords(guess.level, answer, what), isSign = guess.level !== 'none';
        return (
            <>
                <Head icon={Icons.ScanSearch} tint={isSign ? DASHED : GREY} title={title} estimate />
                <div data-ai-level={guess.level} role="img" aria-label={`Estimate: ${LEVELS.find(([l]) => l === guess.level)![1]}`} className="mt-5 flex gap-1.5">
                    {LEVELS.map(([level, name]) => {
                        const on = level === guess.level;
                        return (
                            <div key={level} className="flex-1 text-center">
                                <div className={`h-[6px] rounded-full ${!on ? 'bg-white/10' : isSign ? 'bg-violet-300' : 'bg-zinc-300'}`} />
                                <div className={`mt-2 text-[11px] leading-[14px] font-bold ${!on ? 'text-zinc-500' : isSign ? 'text-violet-200' : 'text-zinc-200'}`}>{name}</div>
                            </div>
                        );
                    })}
                </div>
                <Text>{text}</Text>
                <Lines lines={[...(isVideo ? [{ icon: Icons.Video, name: isSign ? 'Look like AI' : 'Looked at', value: isSign ? `${guess.picture} of ${guess.of} moments` : `${guess.of} moments of the video` }] : many ? [{ icon: Icons.Images, name: isSign ? 'Most like AI' : 'Looked at', value: isSign ? `Picture ${guess.picture} of ${guess.of}` : `${guess.of} pictures` }] : []), ...known]} />
                <Foot>{foot}</Foot>
            </>
        );
    }
    if (step) {
        const isDownload = step.doing === 'download';
        return (
            <>
                <Head icon={Icons.ScanSearch} tint={GREY} title={isDownload ? 'Downloading the detector…' : `Looking at the ${what}…`} />
                <div role="progressbar" aria-label={isDownload ? 'Download' : 'Looking'} aria-valuenow={isDownload ? Math.round(step.part * 100) : undefined} className="mt-4 h-[5px] rounded-full bg-white/10 overflow-hidden">
                    <div className={`h-full rounded-full bg-violet-300 transition-[width] duration-300 ${isDownload ? '' : 'animate-pulse'}`} style={{ width: `${(isDownload ? step.part : (step.picture - 0.5) / step.of) * 100}%` }} />
                </div>
                <Text>{isDownload ? 'Only this time. It stays on this device.' : isVideo || many ? `${isVideo ? 'Moment' : 'Picture'} ${step.picture} of ${step.of}. Each one can take a few seconds.` : 'This can take a few seconds.'}</Text>
                <Lines lines={known} />
                <Foot>It runs on this device: the {what} {many ? 'aren’t' : 'isn’t'} sent to anyone.</Foot>
            </>
        );
    }
    const button = 'h-[42px] rounded-xl text-[13px] font-bold active:scale-[0.98] transition-transform';
    const download = offer.now ? '' : 'The first time it downloads about 28 MB. ', stays = `It runs on this device: the ${what} ${many ? 'aren’t' : 'isn’t'} sent to anyone.`;
    if (hasReason && !hasFailed) {
        return (
            <>
                <AnswerBody answer={answer} />
                <button type="button" data-ai-look onClick={look} className={`${button} mt-4 w-full bg-white text-black`}>Look at the {many ? `${files.length} pictures` : what} too</button>
                <Foot>It estimates if AI made {many ? 'them' : 'it'} from how {many ? 'they look' : 'it looks'}. {download}{stays}</Foot>
            </>
        );
    }
    return (
        <>
            <Head icon={hasFailed ? Icons.CircleAlert : Icons.ScanSearch} tint={GREY} title={hasFailed ? `Couldn’t look at the ${what}` : 'No mark in the file'} />
            <Text>{hasFailed ? 'The connection failed, or this device is short of memory.' : `SkyReels can also look at the ${many ? 'pictures themselves' : `${what} itself`} and estimate if AI made ${many ? 'them' : 'it'}.`}</Text>
            <Lines lines={known} />
            <div className="mt-4 grid grid-cols-[1fr_1.7fr] gap-2">
                <button type="button" onClick={onClose} className={`${button} bg-white/5 border border-white/10 text-white`}>Not now</button>
                <button type="button" data-ai-look onClick={look} className={`${button} bg-white text-black`}>{hasFailed ? 'Try again' : `Look at the ${many ? `${files.length} pictures` : what}`}</button>
            </div>
            <Foot>{download}{stays}</Foot>
        </>
    );
};

const AnswerBody: React.FC<{ answer: AiAnswer }> = ({ answer }) => {
    const { icon, violet, title, text, lines, foot } = wordsFor(answer);
    return <><Head icon={icon} tint={violet ? VIOLET : GREY} title={title} /><Text>{text}</Text><Lines lines={lines} /><Foot>{foot}</Foot></>;
};

const AiDrawer: React.FC = () => {
    const { setAiAnswer } = useStoreSetters();
    const { aiAnswer } = useUIState();
    const close = () => setAiAnswer(null);
    const { shown, isAnimating, sheetRef } = useTargetSheet('ai', aiAnswer, close);
    if (!shown) return null;

    return (
        <div className="sheet-place absolute inset-0 z-[955] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label={shown.guess && !shown.sign && !shown.claim ? 'Check for AI' : wordsFor(shown).title}
                data-ai-drawer
                className={`sheet w-full md:max-w-md rounded-t-[28px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <SheetGrip space={14} />
                <div className="px-5 pt-5 desk:pt-1.5" style={{ paddingBottom: 'calc(20px + var(--sab))' }}>
                    {shown.guess ? <GuessBody answer={shown} offer={shown.guess} onClose={close} /> : <AnswerBody answer={shown} />}
                </div>
            </div>
        </div>
    );
};

export default AiDrawer;
