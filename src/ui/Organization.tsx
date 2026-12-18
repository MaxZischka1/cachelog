import { IncomingInvitations, ManageInvitations } from './CrewInvitations';
import { DeleteAccount } from './DeleteAccount';
import { confirm, showError } from './alerts';
import { Alert } from './Dialog';
import { DataNotice } from './DataNotice';
import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from './accountContext';
import { Button } from './Button';
import { Card } from './Card';
import { TextField } from './NumberField';
import { Body, EmptyState, Muted, Section } from './Section';
import { makeStyles, useColors } from './appearance';
import { radii, spacing, touch, typo } from './theme';
import { fmtDateTime } from './format';

type Entry = { id: string; name: string };
type Member = Entry & { role: 'planter' | 'crew-boss'; email: string; status: 'pending' | 'approved' | 'rejected'; crewId: string | null };
type Roster = { crews: Entry[]; members: Member[] };

function useTask() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Check your connection and try again.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}

export function Organization({ onClose, onSignOut }: { onClose?: () => void; onSignOut?: () => Promise<void> }) {
  const styles = useStyles();
  const colors = useColors();
  const { email, directory, refresh, rpc, signOut, signOutOthers, verifiedAt } = useAccount();
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  // If submission succeeds but the follow-up refresh fails, keep the form closed
  // until a new directory arrives, even for a previously declined request.
  const [submitted, setSubmitted] = useState<{ directory: typeof directory; company: string }>();
  const awaitingRefresh = submitted && submitted.directory === directory;
  const [choice, setChoice] = useState('');
  const [admin, setAdmin] = useState<{ id: string; roster: Roster }>();
  const { busy, error, run } = useTask();
  const membership = directory?.membership;
  const company = directory?.companies.find(c => c.id === choice);
  const companies = directory?.companies.filter(c => c.name.toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  const managed = directory?.adminCompanies.find(c => c.id === admin?.id);
  const canApply = !awaitingRefresh && directory && (!membership || membership.status === 'rejected');
  const pending = membership?.status === 'pending';
  const assigned = membership?.status === 'approved' && membership.crewId;
  const selfAdmin = directory?.adminCompanies.some(c => c.id === membership?.companyId);
  if (deleting) return <DeleteAccount onCancel={() => setDeleting(false)} />;
  const close = managed ? () => setAdmin(undefined) : onClose;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={[styles.width, styles.bar]}>
        <Ionicons name="business-outline" size={22} color={colors.primaryInk} />
        <Text style={styles.kicker}>ORGANIZATION</Text>
        {busy && <ActivityIndicator color={colors.primaryInk} />}
        {close && <Button title={managed ? 'Back' : 'Done'} size="small" variant="ghost" onPress={close} />}
      </View>
      <ScrollView key={managed?.id ?? 'directory'} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.width, styles.content]}>
        {managed && admin ? <RosterPanel company={managed} initial={admin.roster} /> : <>
          <View style={styles.group}>
            <Text accessibilityRole="header" style={styles.heading}>
              {directory?.adminCompanies.length ? 'Manage crews' : canApply ? (company ? 'Join your company' : 'Find your company') : 'Your company'}
            </Text>
            <Muted>{email}</Muted>
          </View>
          {!directory && <Body>Connect to the internet and refresh to load the company directory.</Body>}
          {directory && !assigned && <IncomingInvitations />}
          {directory?.adminCompanies.map(c => (
            <Card key={c.id} title="Company admin" onPress={() => run(async () => {
              const roster = await rpc<Roster>('roster', { p_company: c.id });
              setAdmin({ id: c.id, roster });
            })} chevron>
              <Body bold>{c.name}</Body>
              <Muted>Review requests and assign crews</Muted>
            </Card>
          ))}
          {canApply && !!directory.adminCompanies.length && <Section title="Join a crew yourself">
            <Muted>Choose your company below. Then open its admin roster above to approve your request and assign yourself to a crew.</Muted>
          </Section>}
          {awaitingRefresh ? (
            <Card title="Request sent">
              <Body bold>{submitted.company}</Body>
              <Muted>Refresh to see your approval status.</Muted>
            </Card>
          ) : membership && !company && (
            <Card tone={assigned ? 'ok' : canApply ? 'warning' : 'normal'}>
              <View style={styles.row}>
                <Ionicons name={assigned ? 'checkmark-circle' : canApply ? 'information-circle-outline' : 'time-outline'}
                  size={24} color={assigned ? colors.ok : colors.primaryInk} />
                <Text style={styles.label}>{membership.companyName}</Text>
              </View>
              <Text style={styles.title}>{assigned ? membership.crewName : pending ? 'Approval pending' :
                canApply ? 'Access declined or withdrawn' : 'Approved · Awaiting crew'}</Text>
              <Body>{membership.name}</Body>
              {assigned ? <Muted>{membership.role === 'crew-boss' ? 'Crew boss' : 'Planter'}</Muted> :
                canApply ? <Muted>Check your roster name and email with your company. Choose a company below to apply again.</Muted> :
                <>
                  <Muted>{selfAdmin ? (pending ? 'Open your company above to approve your request and assign a crew.' :
                    'Open your company above to assign yourself to a crew.') : pending ?
                    'Your company reviews your request first. The map and tree log open after crew assignment.' :
                    'Give your crew boss the email above so they can add you to their crew.'}</Muted>
                  {!!verifiedAt && <Muted>Last checked {fmtDateTime(new Date(verifiedAt).toISOString())}</Muted>}
                </>}
            </Card>
          )}
          {canApply && (directory.companies.length === 0 ?
            <EmptyState icon="business-outline" title="No companies listed yet"
              message="Ask your crew boss when your company will be available. Refresh here once it’s listed." /> :
            company ? <>
              <Card title="Planting company">
                <Body bold>{company.name}</Body>
                <Button title="Change company" size="small" variant="secondary" disabled={busy} onPress={() => setChoice('')} />
              </Card>
              <TextField label="Name on the crew list" placeholder="Full name" autoCapitalize="words"
                value={name} onChangeText={setName} editable={!busy} maxLength={80} />
              <Muted>Your company will see your name and email. You can have one active request. An administrator must decline it before you can apply elsewhere.</Muted>
              <Button title="Request access" busy={busy} disabled={!name.trim()} onPress={() => run(async () => {
                await rpc('request_membership', { p_company: company.id, p_name: name.trim() });
                setSubmitted({ directory, company: company.name });
                setChoice('');
                setSearch('');
                await refresh();
              })} />
            </> : <View style={styles.group}>
              {!membership && !directory.adminCompanies.length &&
                <Muted>Choose the company you plant for. Once approved and assigned to a crew, you can open plans and log trees.</Muted>}
              <TextField accessibilityLabel="Search companies" placeholder="Search companies" value={search}
                onChangeText={setSearch} autoCorrect={false} clearButtonMode="while-editing" />
              {companies.map(c => (
                <Card key={c.id} onPress={busy ? undefined : () => { Keyboard.dismiss(); setChoice(c.id); }} chevron>
                  <Body bold>{c.name}</Body>
                </Card>
              ))}
              {!companies.length && <Muted>No matches. Try a shorter name or ask your crew boss how the company is listed.</Muted>}
            </View>)}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Button title="Refresh status" variant={awaitingRefresh || (membership && !assigned && !canApply) ? 'primary' : 'secondary'}
            disabled={busy} onPress={() => run(refresh)} />
          <DataNotice />
          <Button title="Sign out other devices" variant="secondary" disabled={busy} onPress={() => run(async () => {
            if (!await confirm('Sign out other devices?',
              'This device stays signed in. Other devices keep their saved files and may still work until their session tokens and offline access expire.',
              'Sign out others', true)) return;
            try {
              await signOutOthers();
              Alert.alert('Other sessions revoked', 'Other devices will need to sign in again when their current access expires.');
            } catch (e) {
              showError('Could not sign out other devices', e);
            }
          })} />
          <Button title="Sign out" variant="ghost" disabled={busy} onPress={() => run(onSignOut ?? signOut)} />
          <Button title="Delete account" variant="secondary" disabled={busy} onPress={() => setDeleting(true)} />
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

function RosterPanel({ company, initial }: { company: Entry; initial: Roster }) {
  const styles = useStyles();
  const colors = useColors();
  const { rpc, refresh } = useAccount();
  const { busy, error, run } = useTask();
  const [roster, setRoster] = useState<Roster | null>(initial);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState('');
  const [confirm, setConfirm] = useState<'role' | 'remove' | 'withdraw' | null>(null);
  const [crew, setCrew] = useState('');
  const [inviting, setInviting] = useState(false);
  const [query, setQuery] = useState('');
  const members = roster?.members.filter(m => m.status !== 'rejected' &&
    (m.name + ' ' + m.email).toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const pending = members.filter(m => m.status === 'pending');
  const approved = members.filter(m => m.status === 'approved');
  const crews = roster?.crews ?? [];

  async function reload() {
    setEditing('');
    try {
      setRoster(await rpc<Roster>('roster', { p_company: company.id }));
    } catch (e) {
      // Never enable another review against the old list after a failed reload.
      setRoster(null);
      throw e;
    }
  }
  function update(operation: string, fields: Record<string, unknown>) {
    return run(async () => {
      await rpc(operation, { p_company: company.id, ...fields });
      if (operation === 'create_crew') setName('');
      await reload();
      await refresh();
    });
  }

  function row(member: Member) {
    const current = crews.find(c => c.id === member.crewId);
    const review = member.status === 'pending';
    const active = editing === member.id;
    const boss = member.role === 'crew-boss';
    const roleAction = boss ? 'Make planter' : 'Make crew boss';
    return (
      <Card key={member.id}>
        <Body bold>{member.name}</Body>
        <Muted>{member.email}</Muted>
        {!review && <Text style={styles.crew}>{current ? current.name + (boss ? ' · Crew boss' : ' · Planter') : 'Awaiting crew'}</Text>}
        {!active ? <Button size="small" variant="secondary" disabled={busy}
          title={review ? 'Review request' : current ? 'Manage assignment' : crews.length ? 'Assign crew' : 'Manage access'}
          onPress={() => { setEditing(member.id); setCrew(''); setConfirm(null); }} /> : <>
          {review ? (
            <View style={styles.row}>
              <Button style={styles.flex} size="small" title="Decline" variant="danger" disabled={busy}
                onPress={() => update('review_member', { p_user: member.id, p_approve: false })} />
              <Button style={styles.flex} size="small" title="Approve" disabled={busy}
                onPress={() => update('review_member', { p_user: member.id, p_approve: true })} />
            </View>
          ) : confirm === 'withdraw' ? (
            <View style={styles.group}>
              <Body bold>Withdraw field access for {member.name}?</Body>
              <Muted>This removes the crew assignment and requires new company approval before rejoining. Offline access lasts until the next check or expiry. Separate company administrator rights and copies of files are unaffected.</Muted>
              <Button title="Confirm withdrawal" variant="danger" disabled={busy}
                onPress={() => update('withdraw_approval', { p_user: member.id })} />
            </View>
          ) : current && confirm ? (
            <View style={styles.group}>
              <Body bold>{confirm === 'remove' ? 'Remove ' + member.name + ' from ' + current.name + '?' :
                roleAction + ' on ' + current.name + '?'}</Body>
              <Muted>{confirm === 'remove' ?
                'They will lose access to this crew and return to planter status. They stay approved and can be assigned again.' :
                boss ? 'They will lose crew management access and stay on this crew as a planter.' :
                  'They will be able to manage this crew and add approved planters by email.'}</Muted>
              <Button title={confirm === 'remove' ? 'Confirm removal' : 'Confirm role change'} disabled={busy}
                variant={confirm === 'remove' || boss ? 'danger' : 'primary'} onPress={() => confirm === 'remove' ?
                  update('unassign_member', { p_user: member.id }) :
                  update('set_member_role', { p_user: member.id, p_role: boss ? 'planter' : 'crew-boss' })} />
            </View>
          ) : <>
            {crews.map(c => (
              <Pressable key={c.id} accessibilityRole="radio" disabled={busy}
                accessibilityState={{ checked: (crew || member.crewId) === c.id }}
                onPress={() => setCrew(c.id)} style={styles.option}>
                <Ionicons name={(crew || member.crewId) === c.id ? 'radio-button-on' : 'radio-button-off'}
                  color={colors.primaryInk} size={24} />
                <Text style={styles.label}>{c.name}</Text>
              </Pressable>
            ))}
            {boss && crew && crew !== member.crewId ? <Muted>Saving moves this crew boss to the selected crew with their management permissions.</Muted> : null}
            <Button title="Save assignment" disabled={busy || !crew || crew === member.crewId}
              onPress={() => update('assign_crew', { p_user: member.id, p_crew: crew })} />
            <Button title="Withdraw approval" variant="danger" disabled={busy} onPress={() => setConfirm('withdraw')} />
            {current && <>
              <Button title={roleAction} variant="secondary" disabled={busy} onPress={() => setConfirm('role')} />
              <Button title="Remove from crew" variant="danger" disabled={busy} onPress={() => setConfirm('remove')} />
            </>}
          </>}
          {busy && <ActivityIndicator color={colors.primaryInk} />}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Button size="small" title="Cancel" variant="ghost" disabled={busy} onPress={() => setEditing('')} />
        </>}
      </Card>
    );
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>{company.name}</Text>
      <Button title="Refresh roster" variant="secondary" busy={busy} onPress={() => run(reload)} />
      {!!error && !editing && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {roster && <>
        <Section title={`Crews · ${crews.length}`}>
          {!!crews.length && <Muted>{crews.map(c => c.name).join('  ·  ')}</Muted>}
          <TextField label="New crew" placeholder="Crew name" value={name} editable={!busy}
            maxLength={80} onChangeText={setName} autoCapitalize="words" />
          <Button title="Create crew" variant="secondary" disabled={busy || !name.trim()}
            onPress={() => { setEditing(''); void update('create_crew', { p_name: name.trim() }); }} />
        </Section>
        {!!crews.length && <Button title={inviting ? 'Hide invitations' : 'Invite a planter'}
          variant="secondary" disabled={busy} onPress={() => setInviting(!inviting)} />}
        {inviting && !!crews.length && <ManageInvitations company={company} crews={crews} />}
        <TextField accessibilityLabel="Search members" placeholder="Search by name or email" value={query}
          editable={!busy} onChangeText={text => { setQuery(text); setEditing(''); }} autoCapitalize="none" autoCorrect={false} />
        <Section title={`Requests · ${pending.length}`}>
          {pending.length ? pending.map(row) : <Muted>No pending requests.</Muted>}
        </Section>
        <Section title={`Approved · ${approved.length}`}>
          {approved.length ? approved.map(row) : <Muted>No approved members.</Muted>}
        </Section>
      </>}
    </>
  );
}

const useStyles = makeStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  width: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: spacing.lg },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: touch.min, gap: spacing.sm },
  content: { gap: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xxl },
  group: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  option: { flexDirection: 'row', minHeight: touch.min, alignItems: 'center', gap: spacing.md,
    padding: spacing.md, borderRadius: radii.control, borderWidth: 1, borderColor: colors.border },
  kicker: { ...typo.caption, letterSpacing: 1.4, color: colors.primaryInk, flex: 1 },
  heading: { ...typo.largeTitle, color: colors.text },
  title: { ...typo.title3, color: colors.text },
  label: { ...typo.label, flex: 1, color: colors.text },
  crew: { ...typo.subhead, color: colors.primaryInk },
  error: { ...typo.body, color: colors.danger },
}));
