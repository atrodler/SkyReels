import React, { useLayoutEffect, useRef, useState } from 'react';
import { Icons, type IconName } from '../../constants';
import { compactNumber, HOUR, type NetworkHosts, type NetworkProblem, type NetworkSample, type PostKind, type ServiceAnswer, type ServiceId } from '../../services/networkPulse';
import { SectionTitle } from './SettingsParts';
import { useNetworkPulse } from '../../hooks/useNetworkPulse';

/*
 * Settings → Network Status, design "4B" (owner 2026-12-31, docs/history/design/network-status/status-4.png): how the network has been
 * in the last 24 hours, each thing said once. Its code comes when the page opens and nothing of it is left on leaving.
 */

const GOOD = '#22a55a', WARN = '#e0a106', BAD = '#f87171', NONE = 'rgb(255 255 255 / 0.12)';
const KINDS = [['Likes', 'like', '#3987e5'], ['Posts', 'post', '#d95926'], ['Reposts', 'repost', '#199e70'], ['Follows', 'follow', '#c98500']] as const;
const DAY = 24 * HOUR;

const hourName = (at: number) => new Date(at).toLocaleTimeString('en', { hour: 'numeric' });
const dateName = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric' });
const lasted = (ms: number) => {
    const minutes = Math.round(ms / 60e3), days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24;
    return [days && `${days} d`, hours && `${hours} h`, (minutes % 60 || minutes < 60) && `${minutes % 60} min`].filter(Boolean).join(' ');
};
const during = (problems: NetworkProblem[], from: number, to: number) => problems.filter((p) => p.from < to && (p.to ?? Infinity) > from);
const change = (value: number, than: number) => { const p = Math.round(100 * (value / than - 1)); return `${p > 0 ? '+' : ''}${p}%`; };

const Card: React.FC<{ title?: string; icon?: string; note?: string; name: string; children: React.ReactNode }> = ({ title, icon = 'Activity', note, name, children }) => (
    <section data-network={name} className="rounded-[18px] border border-white/[0.08] bg-white/[0.045] p-3.5">
        {title && <div className="flex items-center justify-between gap-2 mb-2.5"><SectionTitle title={title} icon={icon} className="" />{note && <span className="text-[11.5px] text-zinc-500">{note}</span>}</div>}
        {children}
    </section>
);
const Waiting: React.FC<{ failed?: boolean }> = ({ failed }) => (
    <div className="h-16 flex items-center justify-center text-[12px] text-zinc-500">{failed ? 'Can’t be read right now' : <Icons.Loader2 aria-label="Reading" size={16} className="animate-spin" />}</div>
);

/** The last 24 h, a column per hour made of what was done; a tap (or a finger along it) chooses the hour. Under it, that hour's service. */
const HoursChart: React.FC<{ day: NetworkSample[]; chosen: number; onChoose: (at: number) => void; hours: number[]; problems: NetworkProblem[] | null; low: boolean }> = ({ day, chosen, onChoose, hours, problems, low }) => {
    const top = Math.max(1, ...day.map((s) => s.all)) * 1.05;
    const step = [2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => top / s < 4) ?? 2000;
    const lines = Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step);
    const slide = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.type === 'pointermove' && !e.buttons) return;
        const box = e.currentTarget.getBoundingClientRect(), at = hours[Math.min(23, Math.max(0, Math.floor((e.clientX - box.left) / box.width * 24)))];
        if (at !== chosen && day.some((s) => s.at === at)) onChoose(at);
    };
    return (
        <div data-network-chart={day.length} className="relative pl-7">
            <div className={`relative ${low ? 'h-[88px]' : 'h-[132px]'} border-b border-white/15`}>
                {lines.map((v) => (
                    <div key={v} className="absolute -left-7 right-0 h-px" style={{ bottom: `${v / top * 100}%` }}>
                        <span className="absolute left-0 -top-[5px] text-[8.5px] leading-none text-zinc-500 tabular-nums">{v}/s</span>
                        <span className="absolute left-7 right-0 h-px bg-white/[0.07]" />
                    </div>
                ))}
                <div onPointerDown={slide} onPointerMove={slide} className="absolute inset-0 flex touch-pan-y">
                    {hours.map((at) => {
                        const s = day.find((x) => x.at === at);
                        if (!s) return <span key={at} className="flex-1" />;
                        const parts = [...KINDS.map(([, kind, colour]) => [s[kind], colour] as const), [s.all - s.like - s.post - s.repost - s.follow, '#6b7280'] as const];
                        return (
                            <button key={at} data-hour={at} aria-pressed={at === chosen} aria-label={`${hourName(at)}, ${Math.round(s.all)} per second`} onClick={() => onChoose(at)}
                                className={`flex-1 h-full px-px flex flex-col-reverse gap-[1.5px] transition-opacity ${at === chosen ? '' : 'opacity-40 [@media(hover:hover)]:hover:opacity-70'}`}>
                                {parts.map(([v, colour], i) => v / top > 0.008 && <span key={i} className="block w-full rounded-[1.5px]" style={{ height: `${v / top * 100}%`, background: colour }} />)}
                            </button>
                        );
                    })}
                </div>
                {!day.length && <div className="absolute inset-0 flex items-center justify-center gap-2 text-[12px] text-zinc-500"><Icons.Loader2 size={14} className="animate-spin" />Reading the last 24 hours</div>}
            </div>
            <div className="relative h-[18px] text-[9.5px] text-zinc-500">
                {[0, 6, 12, 18].map((i) => <span key={i} className={`absolute top-1 whitespace-nowrap ${i ? '-translate-x-1/2' : ''}`} style={{ left: i ? `${(i + 0.5) / 24 * 100}%` : 0 }}>{hourName(hours[i])}</span>)}
                <span className="absolute top-1 right-0">now</span>
            </div>
            <div data-network-strip className="flex mt-0.5" role="img" aria-label={!problems ? 'Service by hour' : `Hours with problems: ${hours.filter((at) => during(problems, at, at + HOUR).length).length} of 24`}>
                {hours.map((at) => <span key={at} className="flex-1 px-px"><span className="block h-[18px] rounded-[4px]" style={{ background: !problems ? NONE : during(problems, at, at + HOUR).length ? WARN : GOOD }} /></span>)}
            </div>
        </div>
    );
};

const SERVICES: Record<ServiceId, [string, IconName]> = { server: ['Your server', 'Server'], feeds: ['Feeds and search', 'Search'], relay: ['Relay', 'Waypoints'], accounts: ['Accounts', 'IdCard'], live: ['Live data', 'Radio'] };

/** The services' lines always go from 0 to this (option A, owner 2027-01-01: up to the slowest answer, they read as a percentage), and from where an answer is slow. */
const SCALE_MS = 2000, SLOW_MS = 1500, SLOW_AT = `${SLOW_MS / SCALE_MS * 100}%`;

/** A line up to the time each one took to answer, over a scale written below. */
const Services: React.FC<{ services: ServiceAnswer[]; low: boolean }> = ({ services, low }) => {
    return <>
    {services.map(({ id, where, ms }) => {
        const [name, icon] = SERVICES[id], Icon = Icons[icon];
        const colour = ms === null ? BAD : ms > SLOW_MS ? WARN : GOOD, at = `${Math.min(1, (ms ?? 0) / SCALE_MS) * 100}%`;
        return (
            <div key={id} data-service={id} className={`flex items-center gap-[11px] ${low ? 'py-[3px]' : 'py-[7px]'}`}>
                <span className="w-8 h-8 shrink-0 rounded-[10px] border border-white/10 bg-white/[0.05] flex items-center justify-center text-zinc-200"><Icon size={15} /></span>
                <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-[7px]">
                        <b className="text-[13.5px] font-semibold text-white whitespace-nowrap">{name}</b>
                        <span className="text-[11px] text-zinc-500 truncate">{where}</span>
                        <span className={`ml-auto shrink-0 text-[12.5px] font-semibold tabular-nums ${ms === null ? 'text-red-400' : 'text-white'}`}>{ms === null ? 'No answer' : `${ms} ms`}</span>
                    </div>
                    <div data-service-line className={`relative h-(--line) ${low ? 'mt-[6px]' : 'mt-[9px]'} mr-1 rounded-full bg-white/[0.09]`}>
                        {ms !== null && <><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: at, background: colour }} /><span className="absolute top-[calc((var(--line)-var(--dot))/2)] -ml-1 w-(--dot) h-(--dot) rounded-full" style={{ left: at, background: colour }} /></>}
                        <span className="absolute top-[calc((var(--line)-var(--dot))/2)] w-px h-(--dot) bg-white/40" style={{ left: SLOW_AT }} />
                    </div>
                </div>
            </div>
        );
    })}
        <div data-service-scale className={`relative ml-[43px] mr-1 h-3.5 text-[10px] leading-[14px] text-zinc-500 ${low ? '' : 'mt-0.5'}`}>
            <span className="absolute left-0">0</span>
            <span className="absolute left-1/2 -translate-x-1/2">1 s</span>
            <span className="absolute -translate-x-1/2 text-zinc-300" style={{ left: SLOW_AT }}>slow</span>
            <span className="absolute right-0">{services.some((s) => (s.ms ?? 0) > SCALE_MS) ? 'over 2 s' : '2 s'}</span>
        </div>
    </>;
};

/** A square per day of the last two weeks, with how many problems it had, and which they were. */
const Problems: React.FC<{ problems: NetworkProblem[]; now: number; low: boolean }> = ({ problems, now, low }) => {
    const midnight = new Date(now); midnight.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(midnight); d.setDate(d.getDate() - 13 + i); return d; });
    const recent = during(problems, +days[0], now + DAY);
    return (<>
        <div className="flex gap-1 mb-2">
            {days.map((d) => {
                const next = new Date(d); next.setDate(next.getDate() + 1);
                const count = during(problems, +d, +next).length;
                return (
                    <div key={+d} className="flex-1 text-center">
                        <div data-day-problems={count} className="h-[22px] rounded-[6px] flex items-center justify-center text-[11px] font-extrabold text-[#1a1300]" style={{ background: count ? WARN : GOOD }}>{count || ''}</div>
                        <span className="text-[9px] text-zinc-500">{d.getDate()}</span>
                    </div>
                );
            })}
        </div>
        {recent.length === 0 && <p className="text-[12.5px] text-zinc-400">None in two weeks</p>}
        {recent.map((p) => (
            <div key={p.from + p.title} data-problem className={`flex items-center gap-2 text-[12.5px] ${low ? 'py-[2px]' : 'py-[5px]'}`}>
                <span className="w-2 h-2 shrink-0 rounded-[3px]" style={{ background: WARN }} />
                <b className="font-semibold text-white truncate">{p.title}</b>
                <span className="text-[11.5px] text-zinc-500 shrink-0">{dateName(p.from)}</span>
                <span className="ml-auto shrink-0 text-zinc-300">{p.to === null ? 'Not solved yet' : lasted(p.to - p.from)}</span>
            </div>
        ))}
    </>);
};

const Servers: React.FC<{ hosts: NetworkHosts; low: boolean }> = ({ hosts, low }) => (<>
    {hosts.top.map(([name, accounts], i) => (
        <div key={name} data-server={name} className={`relative flex items-center gap-2.5 mt-1 px-[11px] rounded-[9px] overflow-hidden bg-white/[0.03] text-[13px] ${low ? 'py-1' : 'py-[9px]'}`}>
            <span className="absolute inset-y-0 left-0 rounded-r-[6px] bg-[#2a78d6]/30" style={{ width: `${accounts / hosts.top[0][1] * 100}%` }} />
            <span className="relative w-2.5 text-zinc-400">{i + 1}</span>
            <span className="relative flex-1 min-w-0 truncate text-white">{name}</span>
            <b className="relative font-bold text-white tabular-nums">{compactNumber(accounts)}</b>
        </div>
    ))}
    <p className="mt-[11px] text-[12px] leading-[1.45] text-zinc-400"><b className="text-white">{compactNumber(hosts.outside)}</b> accounts live outside Bluesky’s own servers, out of <b className="text-white">{compactNumber(hosts.accounts)}</b></p>
</>);

const SHADES = ['#3987e5', '#2f6db8', '#28568d', '#234569', '#3a3f45'];
/** A bar divided in parts, and each part said under it in the same order. */
const Parts: React.FC<{ parts: [string, number][] }> = ({ parts }) => {
    const all = parts.reduce((a, p) => a + p[1], 0);
    return (<>
        <div className="flex gap-0.5 h-2 mb-[9px]">{parts.map(([name, n], i) => n > 0 && <span key={name} className="rounded-[2px] min-w-[3px]" style={{ flex: n, background: SHADES[i] }} />)}</div>
        <p className="flex flex-wrap gap-x-[9px] gap-y-1 text-[11px] text-zinc-400">
            {parts.map(([name, n]) => <span key={name} className="whitespace-nowrap">{name} <b className="font-semibold text-white">{Math.round(n / all * 100)}%</b></span>)}
        </p>
    </>);
};

const POST_KINDS: [string, PostKind][] = [['Text', 'text'], ['Photos', 'photos'], ['Links', 'links'], ['Quotes', 'quotes'], ['Videos', 'videos']];
const languageName = (code: string) => { try { return new Intl.DisplayNames('en', { type: 'language' }).of(code) ?? code; } catch { return code; } };

const Posted: React.FC<{ day: NetworkSample[] }> = ({ day }) => <Parts parts={POST_KINDS.map(([name, kind]) => [name, day.reduce((a, s) => a + (s.carries[kind] ?? 0), 0)])} />;

const PostLanguages: React.FC<{ day: NetworkSample[] }> = ({ day }) => {
    const langs: Record<string, number> = {};
    for (const s of day) for (const l in s.langs) langs[l] = (langs[l] ?? 0) + s.langs[l];
    const said = Object.entries(langs).sort((a, b) => b[1] - a[1]), rest = said.slice(3).reduce((a, l) => a + l[1], 0);
    if (!said.length) return <Waiting failed />;
    return <Parts parts={[...said.slice(0, 3).map(([l, n]): [string, number] => [languageName(l), n]), ...(rest ? [['Other', rest] as [string, number]] : [])]} />;
};

/** One line with how everything is: a service that doesn't answer, then what Bluesky says of itself. */
const summary = (services: ServiceAnswer[] | null, status: ReturnType<typeof useNetworkPulse>['status']): [string, string, IconName] => {
    if (!services || !status) return ['Checking…', 'text-zinc-400', 'Activity'];
    const silent = services.filter((s) => s.ms === null);
    if (silent.length === services.length) return ['Nothing answers: check your connection', 'text-red-400', 'TriangleAlert'];
    if (silent.length) return [silent.length === 1 ? `${SERVICES[silent[0].id][0]} doesn’t answer` : `${silent.length} services don’t answer`, 'text-red-400', 'TriangleAlert'];
    if (status === 'failed') return ['Every service answers', 'text-emerald-400', 'CircleCheck'];
    const open = status.problems.find((p) => p.to === null);
    if (open) return [open.title, 'text-amber-400', 'TriangleAlert'];
    if (status.says === 'UNDERMAINTENANCE') return ['Bluesky is under maintenance', 'text-amber-400', 'TriangleAlert'];
    if (status.says !== 'UP') return ['Bluesky reports problems', 'text-amber-400', 'TriangleAlert'];
    return ['Everything is working', 'text-emerald-400', 'CircleCheck'];
};

/** Which cards go in each column: one on a phone; two in the window of a big screen, always these (owner 2026-12-31). */
const LAYOUTS = [
    [['state', 'day', 'services', 'problems', 'servers', 'posted', 'languages']],
    [['state', 'day', 'problems', 'posted'], ['services', 'servers', 'languages']],
] as const;
/** Under this height the window's two columns are drawn closer together. */
const LOW = 700;
type CardName = typeof LAYOUTS[0][0][number];

const NetworkPage: React.FC = () => {
    const { day, yesterday, services, status, hosts, readAt, readAgain } = useNetworkPulse();
    /** The hour whose numbers are said; null: the last one. */
    const [picked, setPicked] = useState<number | null>(null);
    const now = readAt ?? Date.now(), thisHour = day.at(-1)?.at ?? Math.floor(now / HOUR) * HOUR;
    const hours = Array.from({ length: 24 }, (_, i) => thisHour - (23 - i) * HOUR);
    const last = day.at(-1), hour = day.find((s) => s.at === picked) ?? last, isLast = hour === last;
    // Not before nearly all the hours are read: with half of them it would be another number.
    const total = day.length >= 20 ? day.reduce((a, s) => a + s.all, 0) / day.length * DAY / 1000 : null;
    const problems = status && status !== 'failed' ? status.problems : null;
    const [text, colour, icon] = summary(services, status), StateIcon = Icons[icon];
    const root = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
    const [columns, setColumns] = useState<1 | 2>(1), [low, setLow] = useState(false);
    // In the window everything is seen without scrolling: closer together when it is low and, if that isn't enough, a little smaller.
    useLayoutEffect(() => {
        const el = root.current!, inside = content.current!;
        let scroller = el.parentElement!;
        while (scroller.parentElement && getComputedStyle(scroller).overflowY !== 'auto') scroller = scroller.parentElement;
        let zoom = 1;
        const measure = () => {
            const isTwo = el.clientWidth >= 700, { paddingTop, paddingBottom } = getComputedStyle(scroller);
            const room = scroller.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
            setColumns(isTwo ? 2 : 1);
            setLow(isTwo && room < LOW);
            const next = isTwo ? Math.max(0.75, Math.min(1, Math.floor(100 * room / (inside.getBoundingClientRect().height / zoom)) / 100)) : 1;
            if (next !== zoom) {
                zoom = next;
                inside.style.zoom = zoom === 1 ? '' : String(zoom);
            }
            // The services' lines and dots take a whole number of the screen's own pixels, rounded up: 2 px at 125 %, or drawn
            // smaller, were 2 of them on one line and 3 on the next (owner 2027-01-01).
            const line = Math.ceil(2 * devicePixelRatio - 0.01), round = Math.ceil(8 * devicePixelRatio - 0.01), dot = round + (round - line) % 2;
            for (const [name, n] of [['--line', line], ['--dot', dot]] as const) inside.style.setProperty(name, `${(n + 0.005) / (devicePixelRatio * zoom)}px`);
        };
        measure();
        const observer = new ResizeObserver(measure);
        for (const one of [el, inside, scroller]) observer.observe(one);
        return () => observer.disconnect();
    }, []);
    const cards: Record<CardName, React.ReactNode> = {
        state: (
            <div className="flex items-center justify-between gap-3 px-1 min-h-6">
                <span data-network-state className={`flex items-center gap-2 min-w-0 text-[13px] font-semibold ${colour}`}><StateIcon size={16} className="shrink-0" /><span className="truncate">{text}</span></span>
                <button onClick={readAgain} disabled={!readAt} aria-label="Read again" className="flex items-center gap-[7px] shrink-0 py-1 text-[12px] text-zinc-400 transition-colors [@media(hover:hover)]:hover:text-white">
                    <span data-network-time>{readAt ? `Read at ${new Date(readAt).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}` : 'Reading…'}</span><Icons.RefreshCw size={13} className={readAt ? '' : 'animate-spin'} />
                </button>
            </div>
        ),
        day: (
            <Card name="day">
                <div className={`grid grid-cols-2 gap-3 ${low ? 'mb-2' : 'mb-3'}`}>
                    <div>
                        <div data-network-hour className="text-[12px] text-zinc-400">{isLast || !hour ? 'Last hour' : hourName(hour.at)}</div>
                        <div className="text-[36px] leading-[1.15] font-extrabold tracking-[-0.04em] text-white tabular-nums"><span data-network-rate>{hour ? Math.round(hour.all).toLocaleString('en') : '---'}</span><span className="text-[18px] font-semibold tracking-normal text-zinc-400">/s</span></div>
                        <div className="text-[11.5px] text-zinc-400 min-h-[17px]">{!hour || !last ? '' : !isLast ? `${change(hour.all, last.all)} vs now` : yesterday ? `${change(hour.all, yesterday)} vs yesterday` : 'actions per second'}</div>
                    </div>
                    <div className="border-l border-white/[0.08] pl-3.5">
                        <div className="text-[12px] text-zinc-400">Last 24 hours</div>
                        <div data-network-total className="text-[36px] leading-[1.15] font-extrabold tracking-[-0.04em] text-white tabular-nums">{total === null ? '---' : compactNumber(total)}</div>
                        <div className="text-[11.5px] text-zinc-400">actions, estimated</div>
                    </div>
                </div>
                <HoursChart day={day} hours={hours} chosen={hour?.at ?? 0} onChoose={setPicked} problems={problems} low={low} />
                <div className={`grid grid-cols-2 gap-x-5 text-[12.5px] ${low ? 'gap-y-0.5 mt-2' : 'gap-y-1.5 mt-3.5'}`}>
                    {KINDS.map(([name, kind, dot]) => (
                        <div key={kind} data-network-kind={kind} className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: dot }} /><span className="flex-1 text-zinc-300">{name}</span><b className="font-bold text-white tabular-nums">{hour ? `${Math.round(hour[kind])}/s` : '---'}</b></div>
                    ))}
                </div>
            </Card>
        ),
        services: (
            <Card name="services" title="Services" icon="Server" note={services ? (services.every((s) => s.ms !== null) ? `all ${services.length} answering` : `${services.filter((s) => s.ms !== null).length} of ${services.length} answering`) : ''}>{services ? <Services services={services} low={low} /> : <Waiting />}</Card>
        ),
        problems: (
            <Card name="problems" title="Problems" icon="TriangleAlert" note="last 14 days">{problems ? <Problems problems={problems} now={now} low={low} /> : <Waiting failed={status === 'failed'} />}</Card>
        ),
        servers: (
            <Card name="servers" title="Biggest independent servers" icon="Globe" note={hosts && hosts !== 'failed' ? `${hosts.active.toLocaleString('en')} servers` : ''}>{hosts && hosts !== 'failed' ? <Servers hosts={hosts} low={low} /> : <Waiting failed={hosts === 'failed'} />}</Card>
        ),
        posted: (
            <Card name="posted" title="What people posted" icon="Image">{total === null ? <Waiting failed={!!readAt} /> : <Posted day={day} />}</Card>
        ),
        languages: (
            <Card name="languages" title="In which language" icon="Languages">{total === null ? <Waiting failed={!!readAt} /> : <PostLanguages day={day} />}</Card>
        ),
    };
    return (
        <div ref={root} data-network-page={columns} data-low={low || undefined}>
            <div ref={content} className="flex items-start gap-3">
                {LAYOUTS[columns - 1].map((names, i) => (
                    <div key={i} className={`flex-1 min-w-0 flex flex-col ${columns > 1 && !low ? 'gap-3' : 'gap-2.5'}`}>
                        {names.map((name) => <React.Fragment key={name}>{cards[name]}</React.Fragment>)}
                    </div>
                ))}
            </div>
        </div>
    );
};
export default NetworkPage;
