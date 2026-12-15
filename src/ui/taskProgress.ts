import { useSyncExternalStore } from 'react';

/** What the status bar says about the one slow thing that is running. */
export interface TaskStatus {
  /** One honest line, e.g. "Drawing the map…". */
  label: string;
  /** 0 to 1 when the work really knows how far along it is; absent when it does not. */
  fraction?: number;
}

/** What a slow job reports. `null` hides the bar while the job waits for the person. */
export type ReportProgress = (status: TaskStatus | null) => void;

/** `step` of `steps` as a bar position. The bar is full only when the job is done. */
export const stepStatus = (label: string, step: number, steps: number): TaskStatus => ({ label, fraction: Math.max(0, Math.min(1, (step - 1) / steps)) });

export function createTaskProgress() {
  let current: { id: number; status: TaskStatus } | null = null;
  let seq = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const snapshot = () => current?.status ?? null;

  /**
   * Shows `label` now and runs `job`. The bar is gone when the job ends, whether it worked or threw
   * (the caller says what went wrong). Only the newest job owns the bar.
   */
  async function run<T>(label: string, job: (report: ReportProgress) => Promise<T>): Promise<T> {
    const id = ++seq;
    const set = (status: TaskStatus | null) => {
      if (id !== seq || (!current && !status)) return;
      current = status ? { id, status } : null;
      emit();
    };
    current = { id, status: { label } };
    emit();
    try {
      return await job(set);
    } finally {
      if (id === seq && current) {
        current = null;
        emit();
      }
    }
  }

  return {
    run,
    getSnapshot: snapshot,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

export const tasks = createTaskProgress();

/** Slow work with a status line at the top of the screen. */
export const withProgress = tasks.run;

export function useTaskStatus(): TaskStatus | null {
  return useSyncExternalStore(tasks.subscribe, tasks.getSnapshot, tasks.getSnapshot);
}

export { paint } from '../import/paint';
