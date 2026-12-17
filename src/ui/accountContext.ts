import { createContext, useContext } from 'react';
import type { Directory } from '../core/account';
type Account = {
  /** The server refused the saved sign-in. Field records stay open; online work waits for a new sign-in. */
  signInNeeded: boolean;
  /** The crew and role were confirmed with the server recently. When false, show a reconnect reminder. */
  accessFresh: boolean;
  rosterReady: boolean;
  members: {id: string; name: string}[];
  userId: string;
  verifiedAt: number;
  email: string | null;
  directory: Directory | null;
  refresh: () => Promise<void>;
  rpc: <T>(name: string, args: Record<string, unknown>) => Promise<T>;
  deleteAccount: (proof: string) => Promise<void>;
  signOutOthers: () => Promise<void>;
  signOut: () => Promise<void>;
};
export const Context = createContext<Account | null>(null);
export function useAccount() {
  const account = useContext(Context);
  if (!account) throw new Error('Missing account provider');
  return account;
}
