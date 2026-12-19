import React, { useRef, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { sendCode } from '../core/account';
import { useAccount } from './accountContext';
import { Button } from './Button';
import { TextField } from './NumberField';
import { Body, Muted, Section } from './Section';
import { makeStyles } from './appearance';
import { spacing, typo } from './theme';

export function DeleteAccount({ onCancel }: { onCancel: () => void }) {
  const { email, deleteAccount } = useAccount();
  const styles = useStyles();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [link, setLink] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const valid = link ? code.trim().startsWith('https://') : /^\d{6,10}$/.test(code);
  async function run(remove = false) {
    if (!email || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove) await deleteAccount(code);
      else {
        await sendCode(email, 'recover');
        setSent(true);
        setCode('');
      }
    } catch (e) {
      setConfirm(false);
      setCode('');
      setError(e instanceof Error ? e.message : 'Could not complete this request.');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return <SafeAreaView style={styles.screen}>
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Section title={confirm ? 'Delete permanently?' : 'Delete account'}>
        <Body bold>{email}</Body>
        <Body>Deleting your account removes your sign-in, sessions, company access and crew membership. You cannot undo this or restore this account’s backups afterward.</Body>
        <Muted>Save any work records you need before continuing. Company plans and counts, including names and assignments, stay in crew history. Local files and shared copies remain. Other phones may work offline until access expires.</Muted>
        {!sent && <Muted>If you’re the only administrator, arrange a replacement with your Blockline operator first.</Muted>}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {confirm ? <>
          <Body bold>Verify this email and permanently delete this account?</Body>
          <Button title="Permanently delete account" variant="danger" busy={busy} onPress={() => run(true)} />
        </> : sent ? <>
          <Body>{link ? 'Paste the unopened sign-in link from your email.' : 'Enter the latest code from your email. You’ll confirm deletion on the next screen.'}</Body>
          <TextField label={link ? 'Sign-in link' : 'Email code'} autoCapitalize="none" autoCorrect={false}
            autoComplete={link ? 'off' : 'one-time-code'} keyboardType={link ? 'default' : 'number-pad'}
            editable={!busy} value={code} onChangeText={s => setCode(link ? s : s.replace(/\D/g, '').slice(0, 10))} />
          <Button title="Review deletion" disabled={!valid || busy} onPress={() => { setError(''); setConfirm(true); }} />
          <Button title={link ? 'Enter a code instead' : 'Got a link instead?'} variant="ghost" disabled={busy} onPress={() => { setLink(!link); setCode(''); }} />
          <Button title="Send another code" variant="ghost" busy={busy} onPress={() => run()} />
        </> : <Button title="Email me a code" busy={busy} disabled={!email} onPress={() => run()} />}
        <Button title="Cancel" variant="secondary" disabled={busy} onPress={onCancel} />
      </Section>
    </ScrollView>
  </SafeAreaView>;
}
const useStyles = makeStyles(c => ({
  screen: { flex: 1, backgroundColor: c.bg },
  content: { padding: spacing.lg, width: '100%', maxWidth: 540, alignSelf: 'center' },
  error: { ...typo.body, color: c.danger },
}));
