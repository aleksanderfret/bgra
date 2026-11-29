'use client';

import {
  ENGINE_OFFLINE_AFTER_MS,
  type EnginePhase,
  isEngineHealthSnapshot,
  layoutIngestFromHealth,
  libraryCatchUpCurrentFromHealth,
  libraryCatchUpFromHealth,
  libraryCatchUpTotalFromHealth,
  phaseFromPoll,
  type WarmStage,
  warmStageFromHealth,
} from '@bga/utils/engine-readiness';
import { useSyncExternalStore } from 'react';

const POLL_MS = 500;

export interface EngineReadiness {
  phase: EnginePhase;
  warmStage: WarmStage | null;
  layoutIngest: boolean;
  libraryCatchUp: boolean;
  libraryCatchUpCurrent: number | null;
  libraryCatchUpTotal: number | null;
  /** True after ready and catch-up finished once this session — survives remounts. */
  everReady: boolean;
  /** False until the first /health poll finishes (ok or failed). */
  hasPolled: boolean;
}

const INITIAL: EngineReadiness = {
  phase: 'starting',
  warmStage: null,
  layoutIngest: false,
  libraryCatchUp: false,
  libraryCatchUpCurrent: null,
  libraryCatchUpTotal: null,
  everReady: false,
  hasPolled: false,
};

/**
 * One poller for the whole app. Each page used to mount its own hook that
 * reset to `starting` — that painted a blue banner for a moment on every
 * navigation. Shared snapshot keeps the last known phase across remounts.
 */
let snapshot: EngineReadiness = INITIAL;
let listeners = new Set<() => void>();
let subscriberCount = 0;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let failedSince: number | null = null;
let offlineAfterMs = ENGINE_OFFLINE_AFTER_MS;
/** Bumped on reset / stop so in-flight fetches cannot write stale results. */
let epoch = 0;

const emit = (): void => {
  for (const listener of listeners) {
    listener();
  }
};

const setSnapshot = (next: Omit<EngineReadiness, 'everReady' | 'hasPolled'>): void => {
  snapshot = {
    ...next,
    hasPolled: true,
    everReady: snapshot.everReady || (next.phase === 'ready' && !next.libraryCatchUp),
  };
  emit();
};

const poll = async (): Promise<void> => {
  const startedEpoch = epoch;
  let health = null;
  try {
    const response = await fetch('/api/engine/health');
    if (response.ok) {
      const payload: unknown = await response.json();
      if (isEngineHealthSnapshot(payload)) {
        health = payload;
      }
    }
  } catch {
    health = null;
  }

  if (startedEpoch !== epoch || subscriberCount === 0) {
    return;
  }

  const now = Date.now();
  if (health === null) {
    failedSince ??= now;
  } else {
    failedSince = null;
  }

  setSnapshot({
    phase: phaseFromPoll({
      health,
      failedForMs: failedSince === null ? 0 : now - failedSince,
      offlineAfterMs,
    }),
    warmStage: warmStageFromHealth(health),
    layoutIngest: layoutIngestFromHealth(health),
    libraryCatchUp: libraryCatchUpFromHealth(health),
    libraryCatchUpCurrent: libraryCatchUpCurrentFromHealth(health),
    libraryCatchUpTotal: libraryCatchUpTotalFromHealth(health),
  });
};

const startPolling = (): void => {
  if (pollTimer !== null) {
    return;
  }
  void poll();
  pollTimer = setInterval(() => {
    void poll();
  }, POLL_MS);
};

const stopPolling = (): void => {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  epoch += 1;
};

const subscribe = (onStoreChange: () => void): (() => void) => {
  listeners.add(onStoreChange);
  subscriberCount += 1;
  if (subscriberCount === 1) {
    startPolling();
  }
  return () => {
    listeners.delete(onStoreChange);
    subscriberCount -= 1;
    if (subscriberCount === 0) {
      stopPolling();
      // Keep last snapshot so a brief unmount (Strict Mode / route overlap)
      // does not flash back to "starting".
    }
  };
};

const getSnapshot = (): EngineReadiness => snapshot;
const getServerSnapshot = (): EngineReadiness => INITIAL;

export const useEngineReadiness = (
  offlineAfterMsOption: number = ENGINE_OFFLINE_AFTER_MS,
): EngineReadiness => {
  offlineAfterMs = offlineAfterMsOption;
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
};

/** Test-only: clear shared poller state between cases. Call after RTL cleanup. */
export const resetEngineReadinessStoreForTests = (): void => {
  stopPolling();
  snapshot = { ...INITIAL };
  failedSince = null;
  listeners = new Set();
  subscriberCount = 0;
  offlineAfterMs = ENGINE_OFFLINE_AFTER_MS;
};
