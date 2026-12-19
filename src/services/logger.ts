/**
 * Centralized logger — single place to change error reporting transport.
 * In dev: forwards to console. In prod: forwards to console (add a remote
 * transport here, e.g. Sentry, when ready).
 *
 * Usage:
 *   import { logger } from './logger';
 *   logger.error('Failed to load posts', error);
 */

type LogLevel = 'error' | 'warn' | 'info';

interface LogEntry {
    level: LogLevel;
    message: string;
    context?: unknown;
    timestamp: string;
}

function report(entry: LogEntry): void {
    // Remote transport hook — replace or augment this in production:
    // e.g. Sentry.captureException(entry.context, { extra: { message: entry.message } });
}

export const logger = {
    error(message: string, context?: unknown): void {
        console.error(`[SkyReels] ${message}`, context ?? '');
        report({ level: 'error', message, context, timestamp: new Date().toISOString() });
    },

    warn(message: string, context?: unknown): void {
        console.warn(`[SkyReels] ${message}`, context ?? '');
        if (import.meta.env.PROD) {
            report({ level: 'warn', message, context, timestamp: new Date().toISOString() });
        }
    },

    info(message: string, context?: unknown): void {
        if (!import.meta.env.PROD) {
            console.info(`[SkyReels] ${message}`, context ?? '');
        }
    },
};
