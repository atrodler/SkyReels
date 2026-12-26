import { MORE_FACES, LESS_FACES, type ReactionFace } from './reactionFaces';

const FACE_STYLE = {
    more: { ink: '#60a5fa', glow: 'rgba(59, 130, 246, 0.75)' },
    less: { ink: '#d1d5db', glow: 'rgba(209, 213, 219, 0.5)' },
};

export interface Feedback { kind: 'more' | 'less'; face: ReactionFace }
/** How long it is on screen; a post asked less of leaves after it. */
export const FACE_MS = 900;
export const pickFace = (kind: Feedback['kind']): Feedback => {
    const faces = kind === 'more' ? MORE_FACES : LESS_FACES;
    return { kind, face: faces[Math.floor(Math.random() * faces.length)] };
};

/** Eyes, brows and mouth only, glowing like neon: 24 px above the post menu, or over the post (keyboard). */
export const FeedbackFace = ({ kind, face, className }: Feedback & { className: string }) => {
    const { ink, glow } = FACE_STYLE[kind];
    return (
        <div className={`absolute ${className} flex justify-center pointer-events-none`} role="status">
            <span className="sr-only">{kind === 'more' ? 'We\'ll show more like this' : 'We\'ll show less like this'}</span>
            <div aria-hidden="true" data-feedback-face={kind} data-face-name={face.name} className="animate-heart-beat">
                <svg
                    width="96" height="96" viewBox="0 0 24 24" overflow="visible"
                    style={{ ['--ink' as string]: ink, ['--zz' as string]: ink, filter: `drop-shadow(0 0 6px ${glow}) drop-shadow(0 0 16px ${glow})` }}
                >
                    <g
                        transform={`rotate(${face.rotate} 12 12) translate(12 12) scale(1.35) translate(-12 -12.6)`}
                        dangerouslySetInnerHTML={{ __html: face.svg }}
                    />
                </svg>
            </div>
        </div>
    );
};
