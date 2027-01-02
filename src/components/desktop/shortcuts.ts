/**
 * The keyboard shortcuts of big screens (docs/specs/desktop.md): the only list of them. `useDesktopKeys` obeys it and
 * `ShortcutsDialog` (Shift + ?) shows it. `keys`: what is pressed, as the browser names it in lower case; two with a
 * space between are pressed one after the other. `also`: another key for the same.
 * `told`: only listed; something else obeys it (usePromptKeys, useEscapeKey).
 */
export interface Shortcut { id: string; keys: string; also?: string; label: string; told?: true }
export const SHORTCUTS: { title: string; rows: Shortcut[] }[] = [
    { title: 'The post', rows: [
        { id: 'post:next', keys: 'arrowdown', also: 'j', label: 'Next post' },
        { id: 'post:previous', keys: 'arrowup', also: 'k', label: 'Previous post' },
        { id: 'post:right', keys: 'arrowright', label: 'Next photo, or post of the thread' },
        { id: 'post:left', keys: 'arrowleft', label: 'Previous photo, or post of the thread' },
        { id: 'post:play', keys: 'space', label: 'Play / pause' },
        { id: 'sound', keys: 'm', label: 'Sound on / off' },
        { id: 'post:zoom', keys: 'z', label: 'Look closely at the photo' },
        { id: 'full', keys: 'f', label: 'Full screen' },
        { id: 'post:like', keys: 'l', label: 'Like' },
        { id: 'post:more', keys: '+', also: '=', label: 'Show more like this' },
        { id: 'post:less', keys: '-', label: 'Show less like this' },
        { id: 'post:comments', keys: 'c', label: 'Comments' },
        { id: 'post:repost', keys: 'r', label: 'Repost or quote' },
        { id: 'post:share', keys: 's', label: 'Share' },
        { id: 'post:save', keys: 'b', label: 'Save' },
        { id: 'post:author', keys: 'u', label: 'Its author' },
        { id: 'post:menu', keys: '.', label: 'Menu (three dots)' },
    ] },
    { title: 'In a menu', rows: [
        { id: 'move', keys: 'arrows', label: 'Move through it', told: true },
        { id: 'choose', keys: 'enter', label: 'Choose', told: true },
        { id: 'close', keys: 'escape', label: 'Close what is on top', told: true },
    ] },
    { title: 'Go to', rows: [
        { id: 'home', keys: 'g h', label: 'Home' },
        { id: 'notifications', keys: 'g n', label: 'Notifications' },
        { id: 'profile', keys: 'g p', label: 'My profile' },
        { id: 'messages', keys: 'g m', label: 'Messages' },
        { id: 'explore', keys: 'g e', label: 'Explore' },
        { id: 'feeds', keys: 'g f', label: 'Feeds' },
        { id: 'trends', keys: 'g t', label: 'Trends' },
        { id: 'people', keys: 'g u', label: 'People' },
        { id: 'search', keys: '/', label: 'Search' },
        { id: 'anywhere', keys: 'ctrl+k', label: 'Go anywhere by writing', told: true },
    ] },
    { title: 'Library', rows: [
        { id: 'Saved', keys: 'g s', label: 'Saved' },
        { id: 'Likes', keys: 'g l', label: 'Likes' },
        { id: 'Lists', keys: 'g i', label: 'Lists' },
        { id: 'History', keys: 'g y', label: 'History' },
    ] },
    { title: 'Open', rows: [
        { id: 'new', keys: 'n', label: 'New post' },
        { id: 'myfeeds', keys: 'y', label: 'My feeds' },
        { id: 'settings', keys: ',', label: 'Settings' },
        { id: 'accounts', keys: 'a', label: 'Accounts' },
        { id: 'menu', keys: 'w', label: 'Menu with names / only icons' },
        { id: 'help', keys: '?', label: 'These shortcuts' },
    ] },
];

const NAMES: Record<string, string> = { arrowdown: '↓', arrowup: '↑', arrowright: '→', arrowleft: '←', space: 'Space', escape: 'Esc', arrows: '↑ ↓ ← →', enter: 'Enter', '?': 'Shift + ?', 'ctrl+k': /Mac|iPad/.test(navigator.platform) ? '⌘ + K' : 'Ctrl + K' };
/** A key as it is written on the screen. */
export const keyName = (key: string) => NAMES[key] ?? key.toUpperCase();
