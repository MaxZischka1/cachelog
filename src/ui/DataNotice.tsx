import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { makeStyles } from './appearance';
import { typo } from './theme';

/** Also available before signing in and while waiting for company review. */
export function DataNotice() {
  const [expanded, setExpanded] = useState(false);
  const styles = useStyles();
  return <View style={styles.group}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.toggle}>
      <Text style={styles.label}>{expanded ? 'Hide data details' : 'How Cachelog uses your data'}</Text>
    </Pressable>
    {expanded && <>
      <Text style={styles.title}>Your company account</Text>
      <Text style={styles.body}>Supabase manages sign-in and stores your email, name, company request, crew and role. Your company administrators see your request and email. Crew bosses can use an approved email to add a planter. The roster shows names and account IDs.</Text>
      <Text style={styles.title}>In the field</Text>
      <Text style={styles.body}>Published plans, including maps, crew names, assignments and rates, are stored in Supabase for listed crew members. For synced blocks, your counts, corrections and plan confirmations upload automatically for your crew bosses. Payroll tallies stay local unless shared. Online maps request tiles for the area you view. If you allow location access, the app can show your position. Shared pins may include coordinates.</Text>
      <Text style={styles.title}>Sharing and sign-out</Text>
      <Text style={styles.body}>Plan files, radio updates, exports and backups can disclose assignments, locations and earnings. Check recipients carefully. Signing out leaves local records for your next sign-in. It cannot recall files already shared. Use a device passcode and contact your company administrator about access changes.</Text>
    </>}
  </View>;
}
const useStyles = makeStyles(c => ({
  group: { gap: 8 },
  toggle: { minHeight: 48, justifyContent: 'center' },
  label: { ...typo.label, color: c.primaryInk },
  title: { ...typo.label, color: c.text },
  body: { ...typo.subhead, color: c.textMuted },
}));
