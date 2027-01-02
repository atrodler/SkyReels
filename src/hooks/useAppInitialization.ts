import { useState, useEffect, useCallback } from 'react';
import { resumeSession, getCurrentUserProfile, listSessions, getProfile, switchAccount, getActiveDid, isSignedOut, openedSignedOut } from '../services/atp';
import { User } from '../types';
import { logger } from '../services/logger';
import { cacheIsFor, reloadAtHome, reloadForAccount } from '../utils/queryCache';

export const useAppInitialization = () => {
   const [isAuthChecking, setIsAuthChecking] = useState(true);
   const [isAuthenticated, setIsAuthenticated] = useState(false);
   /** No account on this device: the app is open to look around (docs/specs/signed-out.md). */
   const [isGuest, setIsGuest] = useState(false);
   const [currentUserProfile, setCurrentUserProfile] = useState<User | null>(null);
   const [accounts, setAccounts] = useState<User[]>([]);

   /** Signed in: the active account's profile, then every account's (the accounts list). */
   const showAccounts = useCallback(async () => {
      setCurrentUserProfile(await getCurrentUserProfile());
      setIsAuthenticated(true);
      const profiles = await Promise.all(listSessions().map(async (s) => {
         const p = await getProfile(s.did);
         // Turned off: its profile says nothing, not even its name.
         return p && !p.handle && s.handle ? { ...p, handle: s.handle, displayName: s.handle } : p;
      }));
      setAccounts(profiles.filter(p => p !== null));
   }, []);

   const checkSession = useCallback(async () => {
      try {
         // Migration: convert old SKYREELS_SESSION to SKYREELS_SESSIONS
         const oldSession = localStorage.getItem('SKYREELS_SESSION');
         if (oldSession && !localStorage.getItem('SKYREELS_SESSIONS')) {
             localStorage.setItem('SKYREELS_SESSIONS', JSON.stringify([JSON.parse(oldSession)]));
             localStorage.setItem('SKYREELS_ACTIVE_DID', JSON.parse(oldSession).did);
             localStorage.removeItem('SKYREELS_SESSION');
         }

         const resumed = await resumeSession();
         // Another account than the one whose saved cache loaded (back from Sign in with Bluesky, or the active one
         // was gone): load the page again with its own (utils/queryCache.ts).
         if (resumed && !cacheIsFor(getActiveDid())) { reloadForAccount(); return; }
         if (resumed) {
            await showAccounts();
         } else setIsGuest(isSignedOut());
      } catch (e) {
         logger.error("Session check error", e);
      } finally {
         setIsAuthChecking(false);
      }
   }, []);

   useEffect(() => {
      checkSession();
   }, [checkSession]);

   /** After a sign-in. Returns true when the page is loading again for the new account: then nothing else may
    *  happen meanwhile (closing the login screen steps back in history, and that navigation cancelled the reload,
    *  so the account signed in before stayed on screen as the new one's). */
   const handleLoginSuccess = useCallback((): boolean => {
      // A new account is now the active one: load the page again so nothing from the account on screen before
      // (feeds, notifications… in memory and saved) shows as this one's (owner 2026-12-17).
      if (openedSignedOut() || !cacheIsFor(getActiveDid())) { reloadForAccount(); return true; }
      void showAccounts();
      return false;
   }, []);

   const switchAccountAction = useCallback(async (did: string) => {
       const switched = await switchAccount(did);
       if (switched) {
           const profile = await getCurrentUserProfile();
           setCurrentUserProfile(profile);
           reloadAtHome(); // Reload to refresh all queries with new agent
       }
   }, []);

   return {
      isAuthChecking,
      isAuthenticated,
      isGuest,
      currentUserProfile,
      accounts,
      handleLoginSuccess,
      checkSession,
      switchAccount: switchAccountAction
   };
};
