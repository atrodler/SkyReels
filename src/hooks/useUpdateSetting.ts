import { accountLocal } from '../utils/accountStorage';
import { HIDE_TEXT_ONLY_STORAGE_KEY, useStoreSetters } from '../store/useAppStore';
import { type DeviceSettings } from '../utils/deviceSettings';
import { isDesktop } from '../utils/desktop';
import { staysBeside } from '../utils/sideMode';
import { applyContentLanguages } from '../services/atp';

/** Settings that belong to this app (everything else in Settings is stored
 *  on Bluesky and handled by SettingsDrawer itself). */
export function useUpdateSetting() {
    const {
        setSettings, updateDeviceSettings, setIsSettingsOpen, setIsEditProfileOpen, setIsManageFeedsOpen
    } = useStoreSetters();
    return (id: string, value?: unknown) => {
        switch (id) {
            case 'hideTextOnly':
                try { accountLocal.setItem(HIDE_TEXT_ONLY_STORAGE_KEY, value ? '1' : '0'); } catch { /* private mode */ }
                setSettings((prev) => ({ ...prev, hideTextOnly: !!value }));
                return;
            case 'device': {
                const changes = value as Partial<DeviceSettings>;
                const next = updateDeviceSettings(changes);
                if ('contentLanguages' in changes) applyContentLanguages(next.contentLanguages);
                return;
            }
            case 'editProfile':
                // Big screens: over Settings, which is there again on Cancel or Save (owner 2026-12-31).
                if (!isDesktop()) setIsSettingsOpen(false);
                setIsEditProfileOpen(true);
                return;
            case 'manageFeeds':
                if (!staysBeside('settings')) setIsSettingsOpen(false);
                setIsManageFeedsOpen(true);
                return;
        }
    };
}
