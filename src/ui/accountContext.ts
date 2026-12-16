import { createContext, useContext } from 'react';
import type { Directory } from '../core/account';
type Account = {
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
