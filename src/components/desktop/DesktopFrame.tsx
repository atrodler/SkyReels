import React from 'react';
import PostGlow from './PostGlow';
import DesktopSidebar from './DesktopSidebar';
import { ColumnHandle } from './Columns';
import { SIDE_PANEL, SIDE_PANEL_MIN } from './layout';
import ButtonNames from './ButtonNames';
import BrowserTab from './BrowserTab';
import { useUnreadNotificationsQuery } from '../../hooks/useQueries';

/** What only big screens have, in a file phones never download: the post's light behind the app, the menu and the
 *  edges of the columns on the right. */
const DesktopFrame: React.FC<Omit<React.ComponentProps<typeof DesktopSidebar>, 'unreadNotifications'> & {
    /** The columns on the right, while they are open. */
    panels: { slot: 0 | 1; pin?: { on: boolean; toggle: () => void }; right: string; width: () => number; max: () => number; onDrag: (px: number) => void; onDone: (px: number) => void }[];
    /** The browser's tab: whose post or profile is open. */
    tab: React.ComponentProps<typeof BrowserTab>;
    /** Behind the app while no post has been on screen yet. */
    firstLight?: string;
}> = ({ panels, tab, firstLight, ...menu }) => {
    const { data: unread = 0 } = useUnreadNotificationsQuery(!menu.isGuest);
    return (
        <>
            <PostGlow whileNone={firstLight} />
            <BrowserTab {...tab} />
            <ButtonNames />
            <DesktopSidebar {...menu} unreadNotifications={unread} />
            {panels.map(({ slot, right, ...panel }) => (
                <ColumnHandle key={slot} label={slot ? 'Resize the second panel' : 'Resize the panel'} slot={slot} {...panel} min={SIDE_PANEL_MIN} initial={SIDE_PANEL} side={-1}
                    className="absolute inset-y-3 z-[71] animate-fade-in" style={{ right }} />
            ))}
        </>
    );
};
export default DesktopFrame;
