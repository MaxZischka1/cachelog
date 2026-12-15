import React, { useState } from 'react';
import { Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { configured, sendCode, verifyCode, type Session } from '../core/account';
import { makeStyles, useColors } from './appearance';
import { Button } from './Button';
import { Ridgeline } from './Ridgeline';
import { Screen } from './Screen';
import { radii, typo } from './theme';

export function Login({ onLogin, offline, message }: {
  onLogin: (user: Session) => Promise<void>; offline: () => Promise<void>; message: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const short = useWindowDimensions().height < 740;
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [link, setLink] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(message);
  const address = email.trim().toLowerCase();
  const valid = sent ? (link ? code.trim().startsWith('https://') : /^\d{6,10}$/.test(code)) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function send() {
    await sendCode(address);
    if (sent) setNotice('A new code is on the way.');
    setCode('');
    setSent(true);
  }
  const submit = () => valid && configured && run(sent ? async () => onLogin(await verifyCode(address, code)) : send);
  return <SafeAreaView edges={['top']} style={styles.page}>
    <Screen style={styles.content}>
      <Ridgeline height={short || sent ? 110 : 184} />
      <View style={styles.form}>
        <Text style={styles.brand} accessibilityRole="header">{sent ? 'Check your email' : 'Cachelog'}</Text>
        <Text style={styles.intro}>{sent ? (link ? 'Copy the link from the email to ' + address + ' and paste it here without opening it.' : 'Enter the sign-in code sent to ' + address + '.') : 'Sign in to join your planting company and crew.'}</Text>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{sent ? (link ? 'Sign-in link' : 'Sign-in code') : 'Email address'}</Text>
          <TextInput key={String(sent) + String(link)} accessibilityLabel={sent ? (link ? 'Sign-in link' : 'Sign-in code') : 'Email address'}
            style={styles.input} value={sent ? code : email} placeholderTextColor={colors.textMuted}
            placeholder={sent ? (link ? 'Paste email link' : 'Enter code') : 'you@example.com'} autoCapitalize="none" autoCorrect={false}
            editable={!busy} autoFocus={sent} autoComplete={sent ? (link ? 'off' : 'one-time-code') : 'email'}
            keyboardType={sent ? (link ? 'default' : 'number-pad') : 'email-address'} returnKeyType="go" onSubmitEditing={submit}
            onChangeText={sent ? v => setCode(link ? v : v.replace(/\D/g, '').slice(0, 10)) : setEmail} />
        </View>
        {notice ? <Text accessibilityRole="alert" style={styles.note}>{notice}</Text> : null}
        {configured ? <Button title={sent ? 'Verify and sign in' : 'Email me a code'} busy={busy} disabled={!valid} onPress={submit} />
          : <Text style={styles.note}>Email sign-in is not configured for this build. You can still use your local plans below.</Text>}
        {sent ? <View>
          <Button title={link ? 'Enter a code instead' : 'Got a link instead?'} variant="secondary" disabled={busy} onPress={() => { setLink(!link); setCode(''); setNotice(''); }} />
          <Button title="Send another code" variant="ghost" disabled={busy} onPress={() => run(send)} />
          <Button title="Change email" variant="ghost" disabled={busy} onPress={() => { setSent(false); setLink(false); setNotice(''); }} />
        </View> : null}
        <View style={styles.local}>
          <Button title="Continue offline" variant="secondary" disabled={busy} onPress={() => run(offline)} />
          <Text style={styles.note}>Offline plans and logs stay on this device, separate from your company workspace.</Text>
        </View>
      </View>
    </Screen>
  </SafeAreaView>;
}
const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 0, gap: 0, maxWidth: 540, width: '100%', alignSelf: 'center' },
  form: { padding: 24, gap: 18 },
  brand: { ...typo.largeTitle, color: c.text, letterSpacing: -1.3 },
  intro: { ...typo.body, color: c.textMuted, marginTop: -10 },
  label: { ...typo.label, color: c.text },
  input: { ...typo.body, minHeight: 56, paddingHorizontal: 16, color: c.text, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radii.control },
  note: { ...typo.subhead, color: c.textMuted },
  local: { borderTopWidth: 1, borderColor: c.borderLight, paddingTop: 18, gap: 12 },
}));
