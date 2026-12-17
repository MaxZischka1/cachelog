import { useFocusEffect } from 'expo-router';
import { LearnMore } from './LearnMore';
import React, { useCallback, useState } from 'react';
import { backupToCloud, fetchCloudBackup, listCloudBackups, readCloudBackupState } from '../core/cloudBackup';
import { useAccount } from './accountContext';
import { Alert } from './Dialog';
import { choose, showError } from './alerts';
import { Button } from './Button';
import { fmtDateTime } from './format';
import { useImportFlow } from './hooks/useImportFlow';
import { Body, Muted, Section } from './Section';
import { useSettings, useStore } from './store';
import { showToast } from './Toast';

/** Crew boss only: the phone's records are copied online by sync; this shows when and restores them. */
export function OnlineBackup() {
  const store = useStore();
  const { settings } = useSettings();
  const { rpc, directory, signInNeeded } = useAccount();
  const flow = useImportFlow();
  const crew = directory?.membership?.crewId;
  const [saved, setSaved] = useState<string | undefined>();
  const [busy, setBusy] = useState<'save' | 'restore' | null>(null);

  const call = useCallback(<T,>(name: string, args: Record<string, unknown>) => {
    if (!crew) throw new Error('Sign in with your crew to use the online backup.');
    return rpc<T>(name, { ...args, p_crew: crew });
  }, [rpc, crew]);

  useFocusEffect(useCallback(() => {
    let live = true;
    readCloudBackupState(store).then(s => { if (live) setSaved(s.savedAt); }).catch(() => {});
    return () => { live = false; };
  }, [store]));

  if (settings?.role !== 'crew-boss' || directory?.membership?.role !== 'crew-boss' || !crew) return null;

  const saveNow = async () => {
    setBusy('save');
    try {
      await backupToCloud(store, call, { force: true });
      setSaved((await readCloudBackupState(store)).savedAt);
      showToast('Online backup saved');
    } catch (e) {
      showError('Could not back up online', e, 'Your records stay on this phone. Try again when you have signal.');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    let text: string | undefined;
    try {
      const copies = (await listCloudBackups(call)).filter(c => c.entries > 0 || c.blocks > 0);
      if (!copies.length) {
        Alert.alert('No online backup yet', 'No phone of yours on this crew has saved an online backup with records in it.');
        return;
      }
      const picked = await choose('Restore which phone?', 'Restoring only adds what this phone is missing.',
        copies.map(c => ({
          value: c.deviceId,
          label: `${c.deviceId === settings.deviceId ? 'This phone' : c.deviceName || 'Another phone'}, ${fmtDateTime(c.savedAt)}, ${c.entries.toLocaleString()} records`,
        })));
      if (!picked) return;
      text = (await fetchCloudBackup(call, picked)).text;
    } catch (e) {
      showError('Could not open the online backup', e);
      return;
    } finally {
      setBusy(null);
    }
    await flow.restoreText(text);
  };

  return (
    <Section title="Online backup">
      <Body>With signal, your tallies, plans and drafts are copied online. {saved ? `Last saved ${fmtDateTime(saved)}.` : 'Not saved online yet.'}</Body>
      <LearnMore>
        <Muted>The copy includes corrections too. Only you can restore it, on a phone signed in as crew boss on this crew. Map pictures are not included; open the plan or map again to bring them back.</Muted>
      </LearnMore>
      <Button title="Back up online now" variant="secondary" disabled={signInNeeded || !!busy || flow.busy}
        busy={busy === 'save'} onPress={saveNow} />
      <Button title="Restore from online backup" variant="secondary" disabled={signInNeeded || !!busy || flow.busy}
        busy={busy === 'restore'} onPress={restore} />
    </Section>
  );
}
