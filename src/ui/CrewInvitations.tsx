import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Text } from 'react-native';
import { useAccount } from './accountContext';
import { confirm } from './alerts';
import { Button } from './Button';
import { Card } from './Card';
import { TextField } from './NumberField';
import { Body, Muted, Section } from './Section';
import { fmtDateTime } from './format';

type Crew = { id: string; name: string };
type Invite = { id: string; crewName: string; expiresAt: string; email?: string; companyName?: string };

function useInvites(company?: string) {
  const { rpc, verifiedAt } = useAccount();
  const [items, setItems] = useState<Invite[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    const request = company ? 'crew_invitations' : 'my_invitations';
    rpc<{ invitations: Invite[] }>(request, company ? { p_company: company } : {}).then(data => {
      if (!active) return;
      setItems(data.invitations);
      setFailed(false);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [company, rpc, verifiedAt, revision]);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your connection and retry.');
    } finally {
      setRevision(n => n + 1);
      lock.current = false;
      setBusy(false);
    }
  }
  const status = <>
    {!!error && <Text accessibilityRole="alert"><Body>{error}</Body></Text>}
    {failed && <Button title="Retry loading invitations" variant="secondary" disabled={busy} onPress={() => setRevision(n => n + 1)} />}
  </>;
  return { items, run, busy, status, visible: !!(items.length || error || failed) };
}

export function IncomingInvitations() {
  const { rpc, refresh, directory } = useAccount();
  const [name, setName] = useState(directory?.membership?.name ?? '');
  const { items, busy, status, visible, run } = useInvites();
  if (!visible) return null;
  return <Section title="Crew invitations">
    {!!items.length && <TextField label="Name on the crew list" placeholder="Your crew-list name" value={name}
      maxLength={80} editable={!busy} autoCapitalize="words" onChangeText={setName} />}
    {items.map(item => <Card key={item.id}>
      <Body bold>{item.companyName} · {item.crewName}</Body>
      <Muted>Planter · Expires {fmtDateTime(item.expiresAt)}</Muted>
      <Button title="Join crew" disabled={!name.trim() || busy} onPress={() => run(async () => {
        await rpc('accept_invitation', { p_invitation: item.id, p_name: name.trim() });
        await refresh();
      })} />
    </Card>)}
    {status}
  </Section>;
}

export function ManageInvitations({ company, crews }: { company: Crew; crews: Crew[] }) {
  const { rpc } = useAccount();
  const { items, busy, status, run } = useInvites(company.id);
  const [email, setEmail] = useState('');
  const [selected, setSelected] = useState('');
  const [notice, setNotice] = useState('');
  const address = email.trim().toLowerCase();
  const crew = crews.find(c => c.id === selected);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address);
  return <Section title="Crew invitations">
    <TextField label="Planter email" placeholder="Planter email" value={email} onChangeText={setEmail}
      autoCapitalize="none" autoCorrect={false} keyboardType="email-address" editable={!busy} maxLength={254} />
    {crews.map(c => <Button key={c.id} title={c.name} variant={selected === c.id ? 'primary' : 'secondary'}
      disabled={busy} onPress={() => setSelected(c.id)} />)}
    <Muted>Invitations appear in Flagline after email verification. Tell the planter which email to use.</Muted>
    <Button title="Create invitation" disabled={!valid || !crew || busy} onPress={() => run(async () => {
      if (!crew) return;
      setNotice('');
      const approved = await confirm('Approve planter access?',
        address + ' can join ' + crew.name + ' at ' + company.name + ' for the next seven days. This replaces any earlier invitation from this company.',
        'Confirm invitation');
      if (!approved) return;
      await rpc('invite_planter', { p_email: address, p_company: company.id, p_crew: crew.id });
      setNotice('Invitation ready for ' + address + '.');
      setEmail('');
    })} />
    {!!notice && <Body>{notice}</Body>}
    {status}
    {items.map(item => <Card key={item.id}>
      <Body bold>{item.email}</Body>
      <Muted>{item.crewName} · Expires {fmtDateTime(item.expiresAt)}</Muted>
      <Button title="Cancel invitation" variant="secondary" disabled={busy} onPress={() => run(async () => {
        if (!await confirm('Cancel invitation?', item.email + ' will lose this invitation to ' + item.crewName + '.', 'Cancel invitation', true, 'Keep invitation')) return;
        await rpc('cancel_invitation', { p_invitation: item.id });
        setNotice('Invitation cancelled.');
      })} />
    </Card>)}
  </Section>;
}
