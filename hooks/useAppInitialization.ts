import { useState, useEffect, useCallback } from 'react';
import { resumeSession, getCurrentUserProfile, agent, listSessions, getProfile, switchAccount } from '../services/atp';
import { User } from '../types';
import { logger } from '../services/logger';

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

   const handleLoginSuccess = useCallback(async () => {
      const profile = await getCurrentUserProfile();
      setCurrentUserProfile(profile);
      setIsAuthenticated(true);
      
      const sessions = listSessions();
      const profiles = await Promise.all(sessions.map(s => getProfile(s.did)));
      setAccounts(profiles.filter(p => p !== null) as User[]);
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
