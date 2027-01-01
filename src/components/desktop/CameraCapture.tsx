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

const PILL = 'h-10 px-5 rounded-full text-[13px] font-bold flex items-center gap-2 active:scale-95 transition-transform';

type Kind = 'photo' | 'video';
const stop = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

/**
 * The app's own camera (docs/specs/desktop.md, *The camera*): any camera of the device, live; Photo or Video, changed
 * right there; shoot, look at it, then use it or try again. It goes to the composer as a file. On a computer also for the
 * first screen's "Take picture" / "Record video"; a phone uses it from the composer's camera button only.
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
    const [shot, setShot] = useState<{ file: File; url: string } | null>(null);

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

    const keep = (blob: Blob, name: string) => {
        const file = new File([blob], name, { type: blob.type });
        setShot({ file, url: URL.createObjectURL(file) });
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
        const plain = type.split(';')[0];
        r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
        r.onstop = () => {
            if (recorder.current !== r) return;
            recorder.current = null;
            setSeconds(null);
            keep(new Blob(parts, { type: plain }), `camera.${plain.split('/')[1]}`);
        };
        recorder.current = r;
        r.start(1000);
        setSeconds(0);
    };
    const stopRecording = useCallback(() => recorder.current?.stop(), []);
    const isRecording = seconds !== null;
    useEffect(() => {
        if (!isRecording) return;
        const start = Date.now();
        const timer = setInterval(() => {
            const s = Math.floor((Date.now() - start) / 1000);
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
    return createPortal(
        <div role="dialog" aria-label={kind === 'photo' ? 'Take picture' : 'Record video'} data-camera className="fixed inset-0 z-[400] flex items-center justify-center px-3 pt-[calc(12px+var(--sat))] pb-[calc(12px+var(--sab))] desk:p-6 bg-black desk:bg-black/85 text-white animate-fade-in">
            <div className="relative w-full h-full desk:h-auto max-w-[960px] max-h-full flex flex-col gap-3">
                <div className="flex items-center gap-3 flex-shrink-0">
                    <h2 className="text-[16px] font-black flex-1">{kind === 'photo' ? 'Take picture' : 'Record video'}</h2>
                    {desktop && !shot && cameras.length > 1 && (
                        <select aria-label="Camera" value={camera || stream?.getVideoTracks()[0]?.getSettings().deviceId || ''} disabled={isRecording}
                            onChange={(e) => { localStorage.setItem(CAMERA_KEY, e.target.value); setCamera(e.target.value); }}
                            className="h-10 max-w-[280px] px-3 rounded-full bg-zinc-900 border border-white/15 text-[13px] font-semibold text-white disabled:opacity-40">
                            {cameras.map((c, i) => <option key={c.deviceId} value={c.deviceId}>{c.label || `Camera ${i + 1}`}</option>)}
                        </select>
                    )}
                    <button aria-label="Close camera" onClick={close} className="w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center hover:bg-white/20"><Icons.X size={18} /></button>
                </div>

                <div className="relative w-full min-h-0 flex-1 desk:aspect-video rounded-[24px] overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                    {shot
                        ? kind === 'photo'
                            ? <img src={shot.url} alt="What the camera took" className="w-full h-full object-contain" />
                            : <video src={shot.url} controls autoPlay playsInline className="w-full h-full object-contain" />
                        : <video ref={live} autoPlay playsInline muted onLoadedData={() => setReady(true)} className={`w-full h-full object-contain ${looksAway ? '' : '-scale-x-100'}`} />}
                    {!shot && !ready && !error && <Icons.Loader2 size={28} className="absolute animate-spin text-white/60" />}
                    {error && !shot && (
                        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center bg-black">
                            <Icons.Camera size={30} className="text-white/50" />
                            <p className="text-[14px] font-semibold text-white/80 max-w-[380px]">{error}</p>
                            <button onClick={() => setAttempt((n) => n + 1)} className={`${PILL} bg-white/10 border border-white/20 hover:bg-white/15`}>Try again</button>
                        </div>
                    )}
                    {isRecording && (
                        <span className="absolute top-4 left-4 h-8 px-3 rounded-full bg-black/70 flex items-center gap-2 text-[13px] font-bold tabular-nums">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />{clock(seconds)} / {clock(MAX_SECONDS)}
                        </span>
                    )}
                    {!shot && ready && kind === 'video' && mic === 'none' && <span className="absolute top-4 right-4 h-8 px-3 rounded-full bg-black/70 flex items-center gap-2 text-[12px] font-semibold"><Icons.VolumeX size={14} />No microphone</span>}
                </div>

                {shot ? (
                    <div className="h-[72px] flex-shrink-0 flex items-center justify-center gap-3">
                        <button onClick={() => setShot(null)} className={`${PILL} bg-white/10 border border-white/20 hover:bg-white/15`}>Try again</button>
                        <button onClick={() => onDone(shot.file)} className={`${PILL} bg-white text-black`}>{kind === 'photo' ? 'Use picture' : 'Use video'}</button>
                    </div>
                ) : (
                    <div className="h-[72px] flex-shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                        {/* Photo or video, without leaving the camera (owner 2027-01-01). Not while it records. */}
                        <div role="radiogroup" aria-label="Photo or video" className={`justify-self-start h-10 p-1 rounded-full bg-white/10 border border-white/15 flex transition-opacity ${isRecording ? 'opacity-0 pointer-events-none' : ''}`}>
                            {(['photo', 'video'] as const).map((k) => (
                                <button key={k} role="radio" aria-checked={kind === k} disabled={isRecording} onClick={() => setKind(k)}
                                    className={`h-full px-3 rounded-full text-[12.5px] font-bold transition-colors ${kind === k ? 'bg-white text-black' : 'text-white/75'}`}>{k === 'photo' ? 'Photo' : 'Video'}</button>
                            ))}
                        </div>
                        <button aria-label={kind === 'photo' ? 'Shoot' : isRecording ? 'Stop recording' : 'Start recording'} disabled={!ready || !!error || (kind === 'video' && mic === 'asking')}
                            onClick={kind === 'photo' ? takePicture : isRecording ? stopRecording : startRecording}
                            className="w-[64px] h-[64px] rounded-full border-4 border-white flex items-center justify-center disabled:opacity-30 active:scale-95 transition-transform">
                            <span className={`transition-all duration-150 ${kind === 'photo' ? 'w-[48px] h-[48px] rounded-full bg-white' : isRecording ? 'w-6 h-6 rounded-md bg-red-500' : 'w-[48px] h-[48px] rounded-full bg-red-500'}`} />
                        </button>
                        {!desktop && cameras.length > 1 && !isRecording && (
                            <button aria-label="Switch camera" onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                                className="justify-self-end w-11 h-11 rounded-full bg-white/10 border border-white/15 flex items-center justify-center active:scale-95 transition-transform"><Icons.SwitchCamera size={20} /></button>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};
export default CameraCapture;
