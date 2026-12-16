import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import Storage from 'expo-sqlite/kv-store';

// This preference belongs to the device. Signing out or changing crews must never resume GPS.
const key = 'cachelog.location.v1';
const web = Platform.OS === 'web';
let keepOff = false;
let allowed: boolean | undefined;
const listeners = new Set<() => void>();

export function locationAllowed() {
  if (allowed === undefined) {
    try {
      const value = web ? localStorage.getItem(key) : Storage.getItemSync(key);
      // Preserve existing installs' permission prompts. Never enable GPS on a read error.
      allowed = value === null || value === 'on';
    } catch {
      allowed = false;
    }
  }
  return allowed;
}

function notify(next: boolean) {
  allowed = next;
  listeners.forEach(listener => listener());
}

export function setLocationAllowed(next: boolean) {
  // A failed write must still stop active watches for the rest of this session.
  if (!next) {
    keepOff = true;
    notify(false);
  }
  const value = next ? 'on' : 'off';
  if (web) localStorage.setItem(key, value);
  else Storage.setItemSync(key, value);
  keepOff = false;
  if (next) notify(true);
}

function onStorage(event: StorageEvent) {
  if (keepOff) return;
  if (event.key === key || event.key === null) notify(event.newValue === 'on');
}

function subscribe(listener: () => void) {
  if (web && !listeners.size) {
    window.addEventListener('storage', onStorage);
    // Another tab might have changed the preference while no screens were listening.
    if (!keepOff) allowed = undefined;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (web && !listeners.size) window.removeEventListener('storage', onStorage);
  };
}

export function useLocationAllowed() {
  return useSyncExternalStore(subscribe, locationAllowed, () => false);
}
