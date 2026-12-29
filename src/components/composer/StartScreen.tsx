import React, { Suspense, useRef, useState } from 'react';
import { Icons } from '../../constants';
import SideModeButton from '../shared/SideModeButton';
import { isDesktop } from '../../utils/desktop';

const CameraCapture = React.lazy(() => import('../desktop/CameraCapture'));

/**
 * The composer's first screen (owner 2026-12-15, `docs/history/design/composer/video-3.png`): Cancel and Drafts on top,
 * "Upload video or photos" (the phone's gallery), "Record video" and "Take picture" (the camera), and
 * "Skip to composer" at the bottom right. Every choice lands in the composer as it was, with the media already in.
 */
interface Props {
    /** The header pill's classes, shared with the composer's own header. */
    pill: string;
    onCancel: () => void;
    onDrafts: () => void;
    /** Files picked or shot: the composer adds them like its own picture button does. */
    onPick: (picked: React.ChangeEvent<HTMLInputElement> | File) => void;
    onSkip: () => void;
}

const StartScreen: React.FC<Props> = ({ pill, onCancel, onDrafts, onPick, onSkip }) => {
    const upload = useRef<HTMLInputElement>(null);
    const record = useRef<HTMLInputElement>(null);
    const photo = useRef<HTMLInputElement>(null);
    const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
        onPick(e);
        e.target.value = ''; // the same file can be picked again
    };
    // A phone opens its own camera app. A computer has none (it showed its files): the camera opens here (owner 2026-12-25).
    const [camera, setCamera] = useState<'photo' | 'video' | null>(null);
    const shoot = (kind: 'photo' | 'video') => { if (isDesktop()) setCamera(kind); else (kind === 'video' ? record : photo).current?.click(); };
    // Dragging the top bar down closes it, like the composer's.
    const dragRef = useRef<number | null>(null);

    const tile = 'rounded-[24px] flex flex-col items-center justify-center transition-transform active:scale-[0.98]';
    return (
        <div className="flex-1 min-h-0 flex flex-col" data-composer-start>
            <div
                className="relative flex justify-between items-center px-5 py-4 touch-none flex-shrink-0"
                onTouchStart={(e) => { dragRef.current = e.touches[0].clientY; }}
                onTouchEnd={(e) => {
                    const start = dragRef.current;
                    dragRef.current = null;
                    if (start !== null && e.changedTouches[0].clientY - start > 30) onCancel();
                }}
            >
                <span data-sheet-grip className="sheet-grip absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span className="block w-9 h-1 rounded-full bg-white/25" /></span>
                <button onClick={onCancel} className={`${pill} bg-red-500/15 border border-red-400/60 text-red-300 hover:bg-red-500/25`} data-cancel-button>Cancel</button>
                <SideModeButton id="composer" className="ml-2 mr-auto" />
                <button onClick={onDrafts} className={`${pill} bg-white/10 border border-white/30 text-white hover:bg-white/15`} data-drafts-button>Drafts</button>
            </div>

            {/* The sheet opens at the composer's half height: the buttons share the room there (up to 200 / 130 px
                tall when there is more), so they always fit. */}
            <div className="flex-1 min-h-0 px-5 pt-1 flex flex-col">
                <button onClick={() => upload.current?.click()} data-start-upload
                    className={`${tile} gap-2 flex-[3_1_0] min-h-0 max-h-[200px] bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-[0_10px_30px_rgba(59,130,246,0.25)]`}>
                    <span className="w-12 h-12 rounded-[16px] bg-white/15 flex items-center justify-center flex-shrink-0"><Icons.Upload size={26} strokeWidth={2} /></span>
                    <span className="text-[17px] font-bold leading-tight">Upload video or photos</span>
                    <span className="text-[12px] text-white/70 leading-none">From your gallery</span>
                </button>
                <div className="flex gap-2.5 mt-2.5 flex-[2_1_0] min-h-0 max-h-[130px]">
                    <button onClick={() => shoot('video')} data-start-record
                        className={`${tile} flex-1 gap-2 bg-white/[0.07] border border-white/10 text-white`}>
                        <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0"><Icons.Video size={21} strokeWidth={2} /></span>
                        <span className="text-[14px] font-bold leading-tight">Record video</span>
                    </button>
                    <button onClick={() => shoot('photo')} data-start-photo
                        className={`${tile} flex-1 gap-2 bg-white/[0.07] border border-white/10 text-white`}>
                        <span className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center flex-shrink-0"><Icons.Camera size={21} strokeWidth={2} /></span>
                        <span className="text-[14px] font-bold leading-tight">Take picture</span>
                    </button>
                </div>
            </div>

            <div className="flex justify-end px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-2.5 flex-shrink-0">
                <button onClick={onSkip} data-start-skip
                    className="h-10 px-4 rounded-full bg-white/10 border border-white/20 text-white text-[14px] font-bold flex items-center gap-2 transition-all active:scale-95 hover:bg-white/15">
                    <Icons.TextAlignStart size={16} />Skip to composer<Icons.ChevronRight size={16} />
                </button>
            </div>

            {camera && (
                <Suspense fallback={null}>
                    <CameraCapture kind={camera} onClose={() => setCamera(null)} onDone={(file) => { setCamera(null); onPick(file); }} />
                </Suspense>
            )}
            {/* The gallery (pictures and a video, like the composer's picture button), and the camera. */}
            <input type="file" ref={upload} className="hidden" multiple accept="image/*,video/*" onChange={pick} data-start-file />
            <input type="file" ref={record} className="hidden" accept="video/*" capture="environment" onChange={pick} data-start-record-file />
            <input type="file" ref={photo} className="hidden" accept="image/*" capture="environment" onChange={pick} data-start-photo-file />
        </div>
    );
};

export default StartScreen;
