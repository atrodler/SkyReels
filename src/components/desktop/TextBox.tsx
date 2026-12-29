import React, { useLayoutEffect, useRef, useState } from 'react';

/** Big screens: a text post's card at its final size (`.post-text`, src/index.css), whatever shape the post's box has
 *  while a thread moves, and that size for the words to fit it. */
export const TextBox: React.FC<{ children: (width: number, height: number) => React.ReactNode }> = ({ children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const measure = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return <div ref={ref} className="post-text">{children(size.w, size.h)}</div>;
};
