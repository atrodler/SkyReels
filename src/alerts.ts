/** The page the phone opens by itself, out of sight, to look for news while the app is closed (android/.../AlertsJob.java):
 *  the app's own code and session, nothing drawn. */
import { resumeSession } from './services/atp';
import { findAlerts } from './services/alertCheck';
import type { PhoneAlert } from './services/phoneAlerts';

const look = async (): Promise<PhoneAlert[]> => ((await resumeSession()) ? findAlerts() : []);
void look().catch(() => []).then((alerts) => (window as unknown as { SkyReelsAlerts?: { done: (alerts: string) => void } }).SkyReelsAlerts?.done(JSON.stringify(alerts)));
