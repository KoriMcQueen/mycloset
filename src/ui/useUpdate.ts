import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const FRESH = 12_000;

/**
 * Looks for a new version whenever the app comes to the front: a home-screen app is rarely opened from nothing.
 * It switches by itself right after opening or once the app is put away. In between it asks, so nothing half-made is lost.
 */
export function useUpdate(safe: boolean) {
  const registration = useRef<ServiceWorkerRegistration>(undefined);
  const shown = useRef(Date.now());
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_, r) => { registration.current = r; void r?.update().catch(() => undefined); } });
  const state = useRef({ ready, safe });
  state.current = { ready, safe };
  useEffect(() => {
    const free = () => state.current.ready && state.current.safe && !document.querySelector('dialog[open]');
    const change = () => {
      if (document.visibilityState === 'hidden') { if (free()) void updateServiceWorker(true); return; }
      shown.current = Date.now();
      void registration.current?.update().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', change);
    const timer = setInterval(() => void registration.current?.update().catch(() => undefined), 30 * 60_000);
    return () => { document.removeEventListener('visibilitychange', change); clearInterval(timer); };
  }, [updateServiceWorker]);
  useEffect(() => {
    if (ready && state.current.safe && Date.now() - shown.current < FRESH && !document.querySelector('dialog[open]')) void updateServiceWorker(true);
  }, [ready, updateServiceWorker]);
  return { ready, update: () => void updateServiceWorker(true) };
}
