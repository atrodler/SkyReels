import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { useDesktop } from '../../utils/desktop';

/** Bluesky's limit for a video. */
const MAX_SECONDS = 180;
/** What the browser can record, best first: Bluesky takes both. */
const VIDEO_TYPES = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
const CAMERA_KEY = 'skyreels_camera';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const whyNot = (e: unknown) => {
    const name = (e as { name?: string })?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'SkyReels can\'t use the camera. Allow it in your browser\'s address bar and try again.';
    if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found on this device.';
    if (name === 'NotReadableError' || name === 'AbortError') return 'The camera is being used by another app.';
    return 'The camera couldn\'t be opened.';
};

const ROUND = 'h-11 rounded-full bg-black/35 border border-white/15 backdrop-blur-xl flex items-center justify-center active:scale-95 transition-[transform,background-color] hover:bg-black/55';
const ANSWER = 'h-[52px] rounded-2xl flex items-center justify-center gap-2 text-[15px] active:scale-[0.98] transition-transform';
const EASE = 'duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]';

type Kind = 'photo' | 'video';
const stop = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

const KINDS: [Kind, string][] = [['photo', 'PHOTO'], ['video', 'VIDEO']];
/** A swipe on the picture of at least this changes between photo and video. */
const SWIPE = 45;

/** White for a photo, red for a video; recording, a square, and the ring fills up to the most Bluesky takes. */
const Shutter: React.FC<{ kind: Kind; seconds: number | null }> = ({ kind, seconds }) => {
    const around = 2 * Math.PI * 40;
    return (
        <>
            <svg viewBox="0 0 84 84" className="absolute inset-0 w-full h-full -rotate-90" fill="none" strokeWidth="4">
                <circle cx="42" cy="42" r="40" stroke="#fff" className={`transition-opacity duration-200 ${seconds === null ? '' : 'opacity-25'}`} />
                {seconds !== null && <circle data-camera-ring cx="42" cy="42" r="40" stroke="#ef4444" strokeLinecap="round" strokeDasharray={`${around * Math.min(1, seconds / MAX_SECONDS)} ${around}`} className="transition-[stroke-dasharray] duration-1000 ease-linear" />}
            </svg>
            <span className={`transition-all ${EASE} ${kind === 'photo' ? 'w-[70px] h-[70px] rounded-[35px] bg-white' : seconds !== null ? 'w-[30px] h-[30px] rounded-[8px] bg-red-500' : 'w-[70px] h-[70px] rounded-[35px] bg-red-500'}`} />
        </>
    );
};

/** The video just recorded, with a play button and a bar. `length`: the browser doesn't know how long a recording is. */
const VideoShot: React.FC<{ url: string; length: number }> = ({ url, length }) => {
    const video = useRef<HTMLVideoElement>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [at, setAt] = useState(0);
    const toggle = () => { const v = video.current; if (v?.paused) v.play().catch(() => {}); else v?.pause(); };
    const part = Math.min(1, at / length);
    return (
        <>
            <video ref={video} src={url} autoPlay playsInline loop onClick={toggle} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} className="w-full h-full object-contain" />
            <div className="absolute inset-x-0 bottom-0 h-28 desk:h-60 bg-gradient-to-t from-black/65 to-transparent pointer-events-none" />
            <div data-camera-player className="absolute inset-x-4 bottom-3 desk:inset-x-[20%] desk:bottom-[100px] flex items-center gap-2 text-[12px] font-bold tabular-nums">
                <button aria-label={isPlaying ? 'Pause' : 'Play'} onClick={toggle} className="w-10 h-10 flex items-center justify-center">{isPlaying ? <Icons.Pause size={18} fill="currentColor" /> : <Icons.Play size={18} fill="currentColor" />}</button>
                <div className="relative flex-1 h-10 flex items-center">
                    <div className="w-full h-[4px] rounded-full bg-white/30 overflow-hidden"><div className="h-full rounded-full bg-white" style={{ width: `${part * 100}%` }} /></div>
                    <input type="range" aria-label="Go to" min={0} max={length} step={0.1} value={Math.min(at, length)} onChange={(e) => { const to = Number(e.target.value); setAt(to); if (video.current) video.current.currentTime = to; }} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                </div>
                <span>{clock(Math.floor(Math.min(at, length)))} / {clock(Math.round(length))}</span>
            </div>
        </>
    );
};

/**
 * The app's own camera (docs/specs/desktop.md, *The camera*): any camera of the device, live; Photo or Video, changed
 * right there; shoot, look at it, then use it or try again. It goes to the composer as a file. On a computer also for the
 * first screen's "Take picture" / "Record video"; a phone uses it from the composer's camera button only. Look: "A5"
 * (owner 2027-01-01, docs/design/composer/camera-a-variants.png, camera-flow.png).
 */
const CameraCapture: React.FC<{ kind?: Kind; onClose: () => void; onDone: (file: File) => void }> = ({ kind: firstKind = 'photo', onClose, onDone }) => {
    const desktop = useDesktop();
    const [kind, setKind] = useState<Kind>(firstKind);
    const live = useRef<HTMLVideoElement>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);
    const recorder = useRef<MediaRecorder | null>(null);
    const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
    const [camera, setCamera] = useState(() => localStorage.getItem(CAMERA_KEY) ?? '');
    const [ready, setReady] = useState(false);
    /** A phone's two sides: the back one first, like its own camera app. */
    const [facing, setFacing] = useState<'environment' | 'user'>('environment');
    const [mic, setMic] = useState<'asking' | 'on' | 'none'>('asking');
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [seconds, setSeconds] = useState<number | null>(null);
    const [shot, setShot] = useState<{ file: File; url: string; length: number } | null>(null);

    // The camera is on only while it is seen: off once something was shot, and on closing.
    const shooting = !shot;
    useEffect(() => {
        if (!shooting) return;
        let alive = true;
        setReady(false);
        setError('');
        let got: MediaStream | null = null;
        const open = async () => {
            if (!navigator.mediaDevices?.getUserMedia) { setError('The camera only works on a secure (https) address.'); return; }
            const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
            const which = !desktop ? { facingMode: { ideal: facing } } : camera ? { deviceId: { exact: camera } } : {};
            try {
                got = await navigator.mediaDevices.getUserMedia({ video: { ...size, ...which }, audio: false });
                if (!alive) { stop(got); return; }
                setStream(got);
                if (live.current) live.current.srcObject = got;
                // Their names are only given once a camera is allowed.
                const all = await navigator.mediaDevices.enumerateDevices().catch(() => []);
                if (alive) setCameras(all.filter((d) => d.kind === 'videoinput' && d.deviceId));
            } catch (e) {
                if (!alive) return;
                // The camera chosen last time is not connected now: any other.
                if (camera && ['OverconstrainedError', 'NotFoundError'].includes((e as { name?: string })?.name ?? '')) { localStorage.removeItem(CAMERA_KEY); setCamera(''); return; }
                setError(whyNot(e));
            }
        };
        open();
        return () => { alive = false; stop(got); setStream(null); };
    }, [camera, facing, desktop, shooting, attempt]);
    // The microphone joins only for a video, so going from Photo to Video doesn't restart the picture. A video without
    // a microphone is still a video.
    useEffect(() => {
        if (!stream || kind !== 'video') return;
        let alive = true;
        setMic('asking');
        navigator.mediaDevices.getUserMedia({ audio: true }).then((sound) => {
            if (!alive) { stop(sound); return; }
            sound.getAudioTracks().forEach((t) => stream.addTrack(t));
            setMic(sound.getAudioTracks().length ? 'on' : 'none');
        }).catch(() => { if (alive) setMic('none'); });
        return () => { alive = false; stream.getAudioTracks().forEach((t) => { t.stop(); stream.removeTrack(t); }); };
    }, [kind, stream]);
    useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

    const keep = (blob: Blob, name: string, length = 0) => {
        const file = new File([blob], name, { type: blob.type });
        setShot({ file, url: URL.createObjectURL(file), length });
    };
    const takePicture = () => {
        const v = live.current;
        if (!v?.videoWidth) return;
        const c = document.createElement('canvas');
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext('2d')?.drawImage(v, 0, 0);
        c.toBlob((b) => { if (b) keep(b, 'camera.jpg'); }, 'image/jpeg', 0.92);
    };
    const startRecording = () => {
        if (!stream) return;
        const type = VIDEO_TYPES.find((t) => window.MediaRecorder?.isTypeSupported(t));
        if (!type) { setError('This browser can\'t record video.'); return; }
        const parts: Blob[] = [];
        const r = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_000_000 });
        const plain = type.split(';')[0], start = performance.now();
        r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
        r.onstop = () => {
            if (recorder.current !== r) return;
            recorder.current = null;
            setSeconds(null);
            keep(new Blob(parts, { type: plain }), `camera.${plain.split('/')[1]}`, Math.max(0.1, (performance.now() - start) / 1000));
        };
        recorder.current = r;
        r.start(1000);
        setSeconds(0);
    };
    const stopRecording = useCallback(() => recorder.current?.stop(), []);
    const isRecording = seconds !== null;
    useEffect(() => {
        if (!isRecording) return;
        const start = performance.now();
        const timer = setInterval(() => {
            const s = Math.floor((performance.now() - start) / 1000);
            setSeconds(s);
            if (s >= MAX_SECONDS - 1) stopRecording();
        }, 250);
        return () => clearInterval(timer);
    }, [isRecording, stopRecording]);

    const close = useCallback(() => {
        const r = recorder.current;
        recorder.current = null; // what was being recorded is not kept
        if (r?.state === 'recording') r.stop();
        onClose();
    }, [onClose]);
    // Escape closes only the camera, not the composer behind it.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [close]);

    // Seen as in a mirror, like every webcam; what is kept is not turned. Not a camera that looks away.
    const looksAway = !desktop ? facing === 'environment' : /back|rear|environment/i.test(cameras.find((c) => c.deviceId === camera)?.label ?? '');
    const canChange = !shot && !isRecording;
    const from = useRef<{ x: number; y: number } | null>(null);
    return createPortal(
        <div role="dialog" aria-label={kind === 'photo' ? 'Take picture' : 'Record video'} data-camera className="fixed inset-0 z-[400] flex items-center justify-center bg-black desk:bg-black/85 desk:p-6 text-white select-none animate-fade-in">
            <div className="relative w-full h-full flex flex-col desk:block desk:w-[min(100%,1200px,calc((100dvh-48px)*16/9))] desk:h-auto desk:aspect-video desk:rounded-[24px] desk:overflow-hidden desk:border desk:border-white/10 bg-black">
                {/* 9:16 on a phone, from its top edge: all that is kept is seen. */}
                <div
                    data-camera-view
                    className="relative w-full min-h-0 flex-[0_1_177.78vw] desk:h-full rounded-b-[28px] desk:rounded-none overflow-hidden bg-black flex items-center justify-center"
                    onTouchStart={(e) => { e.stopPropagation(); from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
                    onTouchMove={(e) => e.stopPropagation()}
                    onTouchEnd={(e) => {
                        e.stopPropagation();
                        const start = from.current, end = e.changedTouches[0];
                        from.current = null;
                        if (!start || !canChange || error) return;
                        const x = end.clientX - start.x;
                        if (Math.abs(x) >= SWIPE && Math.abs(x) > Math.abs(end.clientY - start.y)) setKind(x < 0 ? 'video' : 'photo');
                    }}
                >
                    {shot
                        ? kind === 'photo'
                            ? <img src={shot.url} alt="What the camera took" className="w-full h-full object-contain" />
                            : <VideoShot url={shot.url} length={shot.length} />
                        : <video ref={live} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={`w-full h-full object-contain ${looksAway ? '' : '-scale-x-100'}`} />}
                    {!shot && !ready && !error && <Icons.Loader2 size={28} className="absolute animate-spin text-white/60" />}
                    {error && !shot && (
                        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center bg-black">
                            <Icons.Camera size={30} className="text-white/50" />
                            <p className="text-[14px] font-semibold text-white/80 max-w-[380px]">{error}</p>
                            <button onClick={() => setAttempt((n) => n + 1)} className="h-10 px-5 rounded-full text-[13px] font-bold bg-white/10 border border-white/20 hover:bg-white/15 active:scale-95 transition-transform">Try again</button>
                        </div>
                    )}
                    <div className="absolute inset-x-0 top-0 h-[calc(96px+var(--sat))] bg-gradient-to-b from-black/50 to-transparent pointer-events-none" />
                    {!shot && <div className="hidden desk:block absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/70 to-transparent pointer-events-none" />}
                    {/* Photo or video, without leaving the camera. Not while it records. */}
                    {!shot && !error && (
                        <div role="radiogroup" aria-label="Photo or video" className={`absolute bottom-3.5 desk:bottom-[126px] left-1/2 -translate-x-1/2 h-10 p-1 rounded-full bg-black/50 border border-white/15 backdrop-blur-xl flex transition-opacity duration-200 ${isRecording ? 'opacity-0 pointer-events-none' : ''}`}>
                            <span aria-hidden="true" className={`absolute top-1 bottom-1 left-1 w-[76px] rounded-full bg-white/20 transition-transform ${EASE} ${kind === 'video' ? 'translate-x-[76px]' : ''}`} />
                            {KINDS.map(([k, name]) => (
                                <button key={k} role="radio" aria-checked={kind === k} disabled={isRecording} onClick={() => setKind(k)}
                                    className={`relative h-full w-[76px] rounded-full text-[13px] tracking-[.08em] transition-colors ${kind === k ? 'font-black text-white' : 'font-semibold text-white/75'}`}>{name}</button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="absolute top-[calc(12px+var(--sat))] desk:top-4 inset-x-3 desk:inset-x-4 h-11 flex items-center justify-between pointer-events-none">
                    {!isRecording && <button aria-label="Close camera" onClick={close} className={`${ROUND} w-11 pointer-events-auto`}><Icons.X size={20} /></button>}
                    {desktop && canChange && cameras.length > 1 && (
                        <div className="relative pointer-events-auto">
                            <Icons.Camera size={16} className="absolute left-4 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
                            <select aria-label="Camera" value={camera || stream?.getVideoTracks()[0]?.getSettings().deviceId || ''}
                                onChange={(e) => { localStorage.setItem(CAMERA_KEY, e.target.value); setCamera(e.target.value); }}
                                className={`${ROUND} appearance-none max-w-[300px] pl-10 pr-10 text-[13px] font-bold text-white truncate cursor-pointer`}>
                                {cameras.map((c, i) => <option key={c.deviceId} value={c.deviceId} className="bg-zinc-900">{c.label || `Camera ${i + 1}`}</option>)}
                            </select>
                            <Icons.ChevronDown size={14} className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    )}
                    {!shot && !error && (isRecording || (ready && kind === 'video' && mic === 'none')) && (
                        <span className={`absolute left-1/2 -translate-x-1/2 h-8 px-3 rounded-full flex items-center gap-2 whitespace-nowrap font-bold tabular-nums ${isRecording ? 'bg-red-500 text-[13px]' : 'bg-black/60 text-[12px]'}`}>
                            {mic === 'none' && <Icons.VolumeX size={14} />}{isRecording ? <span data-camera-time>{clock(seconds)}</span> : 'No microphone'}
                        </span>
                    )}
                </div>

                <div className="flex-1 desk:absolute desk:inset-x-0 desk:bottom-3 min-h-[calc(112px+var(--sab))] desk:min-h-0 pb-[var(--sab)] desk:pb-0 flex items-center justify-center">
                    {shot ? (
                        <div className="w-full max-w-[420px] px-5 desk:pb-3 flex gap-3">
                            <button onClick={() => setShot(null)} className={`${ANSWER} flex-1 font-bold bg-white/10 border border-white/10 backdrop-blur-xl`}><Icons.RotateCcw size={17} strokeWidth={2.25} />Retake</button>
                            <button onClick={() => onDone(shot.file)} className={`${ANSWER} flex-[1.5] font-black bg-white text-black`}>{kind === 'photo' ? 'Use picture' : 'Use video'}<Icons.ArrowRight size={17} strokeWidth={2.5} /></button>
                        </div>
                    ) : (
                        <div className="relative w-full px-7 flex items-center justify-center">
                            <button aria-label={kind === 'photo' ? 'Shoot' : isRecording ? 'Stop recording' : 'Start recording'} disabled={!ready || !!error || (kind === 'video' && mic === 'asking')}
                                onClick={kind === 'photo' ? takePicture : isRecording ? stopRecording : startRecording}
                                className="relative w-[84px] h-[84px] rounded-full flex items-center justify-center disabled:opacity-30 active:scale-95 transition-[transform,opacity]">
                                <Shutter kind={kind} seconds={seconds} />
                            </button>
                            {!desktop && cameras.length > 1 && !isRecording && (
                                <button aria-label="Switch camera" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                                    className="absolute right-7 w-12 h-12 rounded-full bg-white/10 border border-white/10 flex items-center justify-center active:scale-95 transition-transform"><Icons.SwitchCamera size={21} /></button>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
};
export default CameraCapture;
