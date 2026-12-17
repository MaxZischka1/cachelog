import { FILE_BACKUP_KEY } from '../core/backupReminder';
import { fmtDateTime } from './format';
import { useFocusEffect } from 'expo-router';
import { LearnMore } from './LearnMore';
import React, { useCallback, useState } from 'react';
import { Keyboard, Text } from 'react-native';
import { MIN_PASSPHRASE } from '../core/backupCrypto';
import { confirm, showError } from './alerts';
import { useColors } from './appearance';
import { shareBackup } from './backupIO';
import { Button } from './Button';
import { useImportFlow } from './hooks/useImportFlow';
import { TextField } from './NumberField';
import { Body, Muted, Section } from './Section';
import { useStore } from './store';
import { withProgress } from './taskProgress';

export function BackupSection() {
  const store = useStore();
  const flow = useImportFlow();
  const colors = useColors();
  const [confirmed, setConfirmed] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    store.syncGet(FILE_BACKUP_KEY).then(raw => {
      const time = Number(raw);
      if (active && time > 0 && time <= Date.now()) setConfirmed(time);
    }).catch(() => {});
    return () => { active = false; };
  }, [store]));
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const longEnough = password.trim().length >= MIN_PASSPHRASE;
  const matches = password === repeat;

  const close = useCallback(() => {
    setCreating(false);
    setPassword('');
    setRepeat('');
  }, []);
  useFocusEffect(useCallback(() => close, [close]));

  const backUp = async (passphrase: string | null) => {
    if (busy || (passphrase !== null && (!longEnough || !matches))) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      if (passphrase === null && !await confirm(
        'Create an unprotected backup?',
        'Anyone with this file can read crew names, locations, account IDs and work records. Save it only in a secure location.',
        'Create unprotected file', true,
      )) return;
      setPassword('');
      setRepeat('');
      const started = Date.now();
      const shared = await withProgress('Starting the backup…', report => shareBackup(store, passphrase, report));
      if (!shared) return;
      close();
      if (await confirm('Did you save the backup?', 'Confirm once the file is safe somewhere other than this phone.', 'Saved a copy', false, 'Not yet')) {
        try {
          await store.syncSet(FILE_BACKUP_KEY, String(started));
          setConfirmed(started);
        } catch (e) {
          showError('Could not record the backup date', e);
        }
      }
    } catch (e) {
      showError('Could not make the backup', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Backup">
      <Body>Save a private copy of this workspace away from your phone.</Body>
      {confirmed > 0 && <Muted>Last file you confirmed · {fmtDateTime(new Date(confirmed).toISOString())}</Muted>}
      <LearnMore>
        <Muted>The file holds this workspace’s blocks, plans, drafts, logs, saved rates and available map pictures. It leaves out sign-in details, radio keys, background tiles and sync status.</Muted>
        <Muted>To restore on a new phone, use the same account, company, crew and role. Restoring adds missing records and keeps existing data. Older backups without account details cannot be restored.</Muted>
      </LearnMore>
      {creating ? <>
        <Body bold>Protect your backup</Body>
        <Muted>Use at least {MIN_PASSPHRASE} characters. Keep the passphrase in a password manager. Flagline cannot recover it.</Muted>
        <Muted>Encrypted backups can hold up to 32 MiB of data. Large map pictures may need to travel separately.</Muted>
        <TextField label="Backup passphrase" secureTextEntry autoCorrect={false} autoComplete="off" autoCapitalize="none"
          editable={!busy} value={password} onChangeText={setPassword} />
        <TextField label="Confirm passphrase" secureTextEntry autoCorrect={false} autoComplete="off" autoCapitalize="none"
          editable={!busy} value={repeat} onChangeText={setRepeat} />
        {!!repeat && !matches && <Text accessibilityRole="alert" style={{ color: colors.danger }}>Passphrases don’t match.</Text>}
        <Button title="Create encrypted backup" disabled={!longEnough || !matches} busy={busy} onPress={() => backUp(password)} />
        <Button title="Cancel" variant="secondary" disabled={busy} onPress={close} />
        <Button title="Export without encryption" variant="ghost" disabled={busy} onPress={() => backUp(null)} />
      </> : <>
        <Button title="Back up this phone" subtitle="Protect a file with a passphrase" variant="secondary" disabled={flow.busy} onPress={() => setCreating(true)} />
        <Button title="Restore from a backup" variant="secondary" busy={flow.busy} onPress={flow.pick} />
      </>}
    </Section>
  );
}
