import { Icons } from '../../constants';

/** The Stories tab of the Home pill: Bluesky has no stories, so for now it only says so (owner 2026-12-30). */
export default function StoriesSoon() {
    return (
        <div data-stories className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 px-8 text-center bg-black desk:bg-transparent rounded-b-[20px] desk:rounded-none">
            <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                <Icons.Zap size={28} className="text-white" />
            </div>
            <div>
                <h2 className="text-[18px] font-black text-white leading-tight">Stories</h2>
                <p className="mt-1 text-[14px] text-gray-400">Coming soon</p>
            </div>
        </div>
    );
}
