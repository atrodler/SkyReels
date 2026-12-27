import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { notify } from '../../services/notices';
import { useDesktop } from '../../utils/desktop';

const isMedia = (f: File) => /^(image|video)\//.test(f.type);
const Area: React.FC<{ onFiles: (files: File[]) => void }> = ({ onFiles }) => {
    const mark = useRef<HTMLSpanElement>(null);
    const [over, setOver] = useState(false);
    const give = useRef(onFiles);
    give.current = onFiles;
    useEffect(() => {
        const box = mark.current?.parentElement;
        if (!box) return;
        const take = (list: FileList) => {
            const files = [...list].filter(isMedia);
            if (files.length) give.current(files); else notify('Only photos and videos can be added', 'CircleAlert');
        };
        const dragOver = (e: DragEvent) => {
            if (!e.dataTransfer?.types.includes('Files')) return;
            e.preventDefault(); e.stopPropagation();
            e.dataTransfer.dropEffect = 'copy';
            setOver(true);
        };
        const leave = (e: DragEvent) => { if (!box.contains(e.relatedTarget as Node | null)) setOver(false); };
        const drop = (e: DragEvent) => {
            setOver(false);
            if (!e.dataTransfer?.files.length) return;
            e.preventDefault(); e.stopPropagation();
            take(e.dataTransfer.files);
        };
        const paste = (e: ClipboardEvent) => {
            const data = e.clipboardData;
            // Copied text can come with a picture of itself (a spreadsheet): the text is what is wanted.
            if (!data?.files.length || data.types.includes('text/plain')) return;
            e.preventDefault();
            take(data.files);
        };
        box.addEventListener('dragenter', dragOver);
        box.addEventListener('dragover', dragOver);
        box.addEventListener('dragleave', leave);
        box.addEventListener('drop', drop);
        box.addEventListener('paste', paste);
        return () => {
            box.removeEventListener('dragenter', dragOver);
            box.removeEventListener('dragover', dragOver);
            box.removeEventListener('dragleave', leave);
            box.removeEventListener('drop', drop);
            box.removeEventListener('paste', paste);
        };
    }, []);
    return (
        <>
            <span ref={mark} hidden />
            {over && (
                <div data-drop-here className="absolute inset-0 z-[300] pointer-events-none flex flex-col items-center justify-center gap-4 bg-black/75 text-white text-center animate-fade-in">
                    <div className="absolute inset-3 rounded-[24px] border-2 border-dashed border-white/55" />
                    <span className="w-[60px] h-[60px] flex items-center justify-center rounded-[20px] bg-white text-black"><Icons.ImagePlus size={28} /></span>
                    <span><b className="block text-[18px] font-extrabold">Drop it here</b><span className="block mt-1 text-[12.5px] text-zinc-300">Up to 4 photos or one video</span></span>
                </div>
            )}
        </>
    );
};

/** Big screens (owner 2026-12-27, idea 7): photos or a video dropped over its parent, or pasted while writing in it, are
 *  added as with its own button. Only where they can be attached: the composer and the comments. */
export const DropArea: React.FC<{ onFiles: (files: File[]) => void }> = ({ onFiles }) => (useDesktop() ? <Area onFiles={onFiles} /> : null);
