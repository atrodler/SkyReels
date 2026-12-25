import React from 'react';
import PostGlow from './PostGlow';
import DesktopSidebar from './DesktopSidebar';
import { useUnreadNotificationsQuery } from '../../hooks/useQueries';

/** What only big screens have, in a file phones never download: the post's light behind the app and the menu. */
const DesktopFrame: React.FC<Omit<React.ComponentProps<typeof DesktopSidebar>, 'unreadNotifications'>> = (props) => {
    const { data: unread = 0 } = useUnreadNotificationsQuery(true);
    return (
        <>
            <PostGlow />
            <DesktopSidebar {...props} unreadNotifications={unread} />
        </>
    );
};
export default DesktopFrame;
