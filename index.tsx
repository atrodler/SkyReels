import React from 'react';
import ReactDOM from 'react-dom/client';
import { validateEnv } from './services/env';
import { QUERY_STALE_MS, QUERY_GC_MS } from './config';
import App from './App';
import { isSettingQuery } from './hooks/usePreferences';
import { AppStoreProvider } from './store/useAppStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { get, set, del } from 'idb-keyval';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';

validateEnv();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: QUERY_STALE_MS,
      gcTime: QUERY_GC_MS,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const indexedDBPersister = createAsyncStoragePersister({
    storage: {
        getItem: async (key) => await get(key),
        setItem: async (key, value) => await set(key, value),
        removeItem: async (key) => await del(key),
    },
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{ persister: indexedDBPersister }}
          onSuccess={() => queryClient.invalidateQueries({ predicate: q => isSettingQuery(q.queryKey) })}
      >
        <AppStoreProvider>
          <App />
        </AppStoreProvider>
      </PersistQueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => {
        console.error('Service worker registration failed', err);
      });
  });
}