import type { PinKind } from '../core/types';

/** Kinds that mean nothing without a few words; every other kind saves on one tap. */
export function pinNeedsWords(kind: PinKind): boolean {
  return kind === 'note' || kind === 'question';
}
