import { Redirect } from 'expo-router';
import React from 'react';
import { useAccount } from '../ui/accountContext';

export default function Index() {
  const { directory } = useAccount();
  return <Redirect href={directory?.membership?.role === 'crew-boss' ? '/boss' : '/planter'} />;
}
