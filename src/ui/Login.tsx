import { DataNotice } from './DataNotice';
import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { configured, sendCode, verifyCode, type Session } from '../core/account';
import { makeStyles, useColors } from './appearance';
import { Button } from './Button';
import { BlocklineMark } from './BlocklineMark';
import { PhotoHero } from './PhotoHero';
import { Screen } from './Screen';
import { radii, typo } from './theme';

export function Login({ onLogin, message }: {
  onLogin: (user: Session) => Promise<void>; message: string;
}) {
  const styles = useStyles();
  const colors = useColors();
  const short = useWindowDimensions().height < 740;
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [link, setLink] = useState(false);
  const [recover, setRecover] = useState(false);
  const lock = useRef(false);
  const [lastRequest, setLastRequest] = useState({ address: '', time: 0 });
  const [now, setNow] = useState(Date.now);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(message);
  const address = email.trim().toLowerCase();
  const wait = lastRequest.address === address ? Math.max(0, Math.ceil((lastRequest.time + 60000 - now) / 1000)) : 0;
  const counting = wait > 0;
  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [counting]);
  const valid = sent ? (link ? code.trim().startsWith('https://') : /^\d{6,10}$/.test(code)) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try { await action(); }
    catch (e) { setNotice(e instanceof Error ? e.message : 'Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  }
  async function send() {
    if (wait) { setSent(true); return; }
    await sendCode(address, recover ? 'recover' : 'join');
    const time = Date.now();
    setLastRequest({ address, time });
    setNow(time);
    if (sent) setNotice('Check your inbox for the latest email.');
    setCode('');
    setSent(true);
  }
  const submit = () => valid && configured && run(sent ? async () => onLogin(await verifyCode(address, code)) : send);
  const intro = sent
    ? link ? 'Copy the unopened link from the email to ' + address + ' and paste it here.'
      : recover ? 'If ' + address + ' has an account, enter the latest code from your inbox.'
      : 'Enter the sign-in code sent to ' + address + '.'
    : recover ? 'Enter the email you used for Blockline. This won’t create a new account.'
      : 'Use your own email to join your company or open your assigned crew.';
  return <SafeAreaView edges={['top']} style={styles.page}>
    <Screen style={styles.content}>
      <PhotoHero height={short || sent ? 150 : 280}>
        <BlocklineMark size={sent ? 24 : 30} onPhoto />
        {sent ? null : <Text style={styles.tagline}>Built by tree planters.</Text>}
      </PhotoHero>
      <View style={styles.form}>
        <Text style={styles.brand} accessibilityRole="header">{sent ? 'Check your email' : recover ? 'Recover account' : 'Sign in'}</Text>
        <Text style={styles.intro}>{intro}</Text>
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{sent ? (link ? 'Sign-in link' : 'Sign-in code') : 'Email address'}</Text>
          <TextInput key={String(sent) + String(link)} accessibilityLabel={sent ? (link ? 'Sign-in link' : 'Sign-in code') : 'Email address'}
            style={styles.input} value={sent ? code : email} placeholderTextColor={colors.textFaint}
            placeholder={sent ? (link ? 'Paste email link' : 'Enter code') : 'you@example.com'} autoCapitalize="none" autoCorrect={false}
            editable={!busy} autoFocus={sent} autoComplete={sent ? (link ? 'off' : 'one-time-code') : 'email'}
            keyboardType={sent ? (link ? 'default' : 'number-pad') : 'email-address'} returnKeyType="go" onSubmitEditing={submit}
            onChangeText={sent ? v => setCode(link ? v : v.replace(/\D/g, '').slice(0, 10)) : setEmail} />
        </View>
        {notice ? <Text accessibilityRole="alert" style={styles.note}>{notice}</Text> : null}
        {configured ? <Button title={sent ? 'Verify and sign in' : wait ? 'Enter the code you received' : 'Email me a code'} busy={busy} disabled={!valid} onPress={submit} />
          : <Text style={styles.note}>This build is missing its sign-in configuration. Contact your company.</Text>}
        {sent ? <View>
          <Button title={link ? 'Enter a code instead' : 'Got a link instead?'} variant="secondary" disabled={busy} onPress={() => { setLink(!link); setCode(''); setNotice(''); }} />
          <Text style={styles.note}>No email? Check junk mail and the spelling of your address. Use only the latest code.</Text>
          <Button title={wait ? 'Resend in ' + wait + 's' : 'Send another code'} variant="ghost" disabled={busy || counting} onPress={() => run(send)} />
          <Button title="Change email" variant="ghost" disabled={busy} onPress={() => { setSent(false); setLink(false); setCode(''); setNotice(''); }} />
        </View> : configured ? <Button title={recover ? 'Back to sign in' : 'Recover account'} variant="ghost" disabled={busy}
          onPress={() => { setRecover(!recover); setNotice(''); }} /> : null}
        <View style={styles.local}>
          {recover ? <>
            <Text style={styles.label}>Changing phones?</Text>
            <Text style={styles.note}>Your crew and available published plans follow your account. Keep your old phone until you’ve saved a backup of drafts, personal history and unsent counts.</Text>
            <Text style={styles.note}>Lost your phone? After signing in, open Organization to sign out other devices. If you lost access to your inbox, recover it with your email provider first.</Text>
          </> : <>
            <Text style={styles.label}>Your field account</Text>
            <Text style={styles.note}>New members start as planters. Your company approves access and assigns your crew. Only a company administrator can grant crew boss access.</Text>
            <Text style={styles.note}>Sign in before leaving coverage. On an authorized phone, field access lasts up to seven days for planters and 24 hours for crew bosses between checks.</Text>
          </>}
          <DataNotice />
        </View>
      </View>
    </Screen>
  </SafeAreaView>;
}
const useStyles = makeStyles(c => ({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 0, gap: 0, maxWidth: 540, width: '100%', alignSelf: 'center' },
  form: { padding: 24, gap: 18 },
  brand: { ...typo.display, color: c.text },
  tagline: { ...typo.body, color: c.bandText, maxWidth: 420 },
  intro: { ...typo.body, color: c.textMuted, marginTop: -10 },
  label: { ...typo.label, color: c.text },
  input: { ...typo.body, minHeight: 56, paddingHorizontal: 16, color: c.text, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radii.control },
  note: { ...typo.subhead, color: c.textMuted },
  local: { borderTopWidth: 1, borderColor: c.borderLight, paddingTop: 18, gap: 12 },
}));
