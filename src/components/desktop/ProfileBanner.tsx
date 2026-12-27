import React from 'react';

/** Big screens: a profile's cover behind its header (docs/history/design/desktop/round4-profile.jpg), darkened for
 *  the words and fading out over the grid's first row. A column is narrower and has the phone's header: a lower one. */
const ProfileBanner: React.FC<{ url: string; isColumn?: boolean }> = ({ url, isColumn }) => (
    <div aria-hidden="true" data-profile-banner className={`absolute inset-x-0 -top-[52px] ${isColumn ? 'h-[260px]' : 'h-[380px]'} pointer-events-none`} style={{ maskImage: 'linear-gradient(to bottom, #000 35%, transparent)' }}>
        <img src={url} alt="" className="w-full h-full object-cover animate-fade-in" />
        <div className="absolute inset-0 bg-gradient-to-b from-black/45 to-black/70" />
    </div>
);
export default ProfileBanner;
