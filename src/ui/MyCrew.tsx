import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from './accountContext';
import { Button } from './Button';
import { Card } from './Card';
import { TextField } from './NumberField';
import { Body, Muted, Section } from './Section';
import { makeStyles, useColors } from './appearance';
import { spacing, touch, typo } from './theme';

type Crew = { members: { id: string; name: string }[] };

export function MyCrew({ onClose }: { onClose: () => void }) {
  const { directory } = useAccount();
  const m = directory?.membership;
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={[styles.width, styles.bar]}>
        <Text style={styles.kicker}>MY CREW</Text>
        <Button title="Done" size="small" variant="ghost" onPress={onClose} />
      </View>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.width, styles.content]}>
        {m?.status === 'approved' && m.role === 'crew-boss' && m.crewId ?
          <CrewPanel key={m.crewId} name={m.crewName ?? 'My crew'} company={m.companyName} /> :
          <Body>Only a crew boss with a current assignment can manage crew members.</Body>}
      </ScrollView>
    </SafeAreaView>
  );
}

function CrewPanel({ name, company }: { name: string; company: string }) {
  const { rpc } = useAccount();
  const styles = useStyles();
  const colors = useColors();
  const [crew, setCrew] = useState<Crew | null>(null);
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const locked = useRef(false);
  const address = email.trim();
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address);

  useEffect(() => {
    let cancelled = false;
    rpc<Crew>('my_crew', {}).then(data => {
      if (!cancelled) setCrew(data);
    }).catch(() => {
      if (!cancelled) setError('Could not load the roster. Check your connection and crew assignment, then retry.');
    });
    return () => { cancelled = true; };
  }, [rpc, reload]);

  function refresh() {
    setCrew(null);
    setError('');
    setReload(n => n + 1);
  }

  async function add() {
    if (locked.current || !valid || !crew) return;
    locked.current = true;
    Keyboard.dismiss();
    setAdding(true);
    setNotice('');
    setError('');
    try {
      await rpc('add_crew_member', { p_email: address });
      setEmail('');
      setNotice('Check the updated list below. Only eligible planters can be added.');
      refresh();
    } catch {
      setError('Could not confirm this request. Refresh the roster before retrying.');
    } finally {
      locked.current = false;
      setAdding(false);
    }
  }

  return (
    <>
      <View>
        <Text accessibilityRole="header" style={styles.title}>{name}</Text>
        <Muted>{company}</Muted>
      </View>
      <Card>
        <TextField label="Planter email" value={email} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} editable={!!crew && !adding}
          placeholder="name@example.com" onChangeText={value => { setEmail(value); setNotice(''); }} />
        <Muted>Use the exact email they signed in with. Your company must approve them first and they must have no crew assignment.</Muted>
        <Button title="Add to crew" disabled={!valid || !crew} busy={adding} onPress={add} />
        {!!notice && !!crew && <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
      </Card>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!crew && !error ? <ActivityIndicator color={colors.primaryInk} /> :
        <Button title={crew ? 'Refresh roster' : 'Retry'} variant="secondary" disabled={adding} onPress={refresh} />}
      {crew && <Section title={`Planters · ${crew.members.length}`}>
        {crew.members.length ? crew.members.map(member => (
          <Card key={member.id}><Body bold>{member.name}</Body></Card>
        )) : <Muted>No planters assigned yet.</Muted>}
      </Section>}
    </>
  );
}

const useStyles = makeStyles(c => ({
  screen: { flex: 1, backgroundColor: c.bg },
  width: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: touch.min },
  content: { gap: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xxl },
  kicker: { ...typo.caption, letterSpacing: 1.4, color: c.primaryInk },
  title: { ...typo.largeTitle, color: c.text },
  notice: { ...typo.body, color: c.text },
  error: { ...typo.body, color: c.danger },
}));
