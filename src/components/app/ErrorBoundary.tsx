import React from 'react';
import { logger } from '../../services/logger';
import { isMissingPartError, reloadForNewVersion } from '../../utils/newVersion';

interface Props {
    children: React.ReactNode;
    fallback?: React.ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
    /** A new version was published: the page is reloading into it (nothing to show meanwhile). */
    reloading?: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
    state: State = { hasError: false, error: null };

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo) {
        // A part of the app from a version that is no longer published: reload into the new one (utils/newVersion.ts).
        if (isMissingPartError(error) && reloadForNewVersion()) { this.setState({ reloading: true }); return; }
        logger.error('[ErrorBoundary] Uncaught error', { error, componentStack: info.componentStack });
    }

    render() {
        if (this.state.hasError) {
            if (this.state.reloading) return <div className="h-screen bg-black" />;
            if (this.props.fallback) return this.props.fallback;
            return (
                <div className="flex flex-col items-center justify-center h-screen bg-black text-white gap-4 p-8">
                    <div className="text-4xl">⚠️</div>
                    <p className="text-lg font-semibold">Something went wrong</p>
                    <p className="text-sm text-white/50 text-center">{this.state.error?.message}</p>
                    <button
                        onClick={() => window.location.reload()}
                        className="mt-2 px-6 py-2 rounded-full bg-white/10 border border-white/20 text-sm hover:bg-white/20 transition-all"
                    >
                        Reload app
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}
