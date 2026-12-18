import { useState, useEffect, useCallback } from 'react';
import { resumeSession, getCurrentUserProfile, listSessions, getProfile, switchAccount, getActiveDid } from '../services/atp';
import { User } from '../types';
import { logger } from '../services/logger';
import { cacheIsFor, reloadForAccount } from '../utils/queryCache';

export const useAppInitialization = () => {
   const [isAuthChecking, setIsAuthChecking] = useState(true);
   const [isAuthenticated, setIsAuthenticated] = useState(false);
   const [currentUserProfile, setCurrentUserProfile] = useState<User | null>(null);
   const [accounts, setAccounts] = useState<User[]>([]);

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
            const profile = await getCurrentUserProfile();
            setCurrentUserProfile(profile);
            setIsAuthenticated(true);
            
            // Load all accounts profiles
            const sessions = listSessions();
            const profiles = await Promise.all(sessions.map(s => getProfile(s.did)));
            setAccounts(profiles.filter(p => p !== null) as User[]);
         }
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
      if (!cacheIsFor(getActiveDid())) { reloadForAccount(); return true; }
      void (async () => {
         const profile = await getCurrentUserProfile();
         setCurrentUserProfile(profile);
         setIsAuthenticated(true);
         const sessions = listSessions();
         const profiles = await Promise.all(sessions.map(s => getProfile(s.did)));
         setAccounts(profiles.filter(p => p !== null) as User[]);
      })();
      return false;
   }, []);

   const switchAccountAction = useCallback(async (did: string) => {
       const switched = await switchAccount(did);
       if (switched) {
           const profile = await getCurrentUserProfile();
           setCurrentUserProfile(profile);
           window.location.reload(); // Reload to refresh all queries with new agent
       }
   }, []);

   return {
      isAuthChecking,
      isAuthenticated,
      currentUserProfile,
      accounts,
      handleLoginSuccess,
      checkSession,
      switchAccount: switchAccountAction
   };
};
