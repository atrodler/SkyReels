import React from 'react';
import PostGlow from './PostGlow';
import DesktopSidebar from './DesktopSidebar';
import { ColumnHandle } from './Columns';
import { SIDE_PANEL, SIDE_PANEL_MIN } from './layout';
import { useUnreadNotificationsQuery } from '../../hooks/useQueries';

/** What only big screens have, in a file phones never download: the post's light behind the app, the menu and the
 *  edge of the column on the right. */
const DesktopFrame: React.FC<Omit<React.ComponentProps<typeof DesktopSidebar>, 'unreadNotifications'> & {
    /** The column on the right, while it is open. */
    panel: { width: () => number; max: () => number; onDrag: (px: number) => void; onDone: (px: number) => void } | null;
}> = ({ panel, ...menu }) => {
    const { data: unread = 0 } = useUnreadNotificationsQuery(true);
    return (
        <>
            <PostGlow />
            <DesktopSidebar {...menu} unreadNotifications={unread} />
            {panel && (
                <ColumnHandle label="Resize the panel" {...panel} min={SIDE_PANEL_MIN} initial={SIDE_PANEL} side={-1}
                    className="absolute inset-y-3 z-[71] animate-fade-in" style={{ right: 'calc(var(--panel-w) + 12px)' }} />
            )}
        </>
    );
};
export default DesktopFrame;
