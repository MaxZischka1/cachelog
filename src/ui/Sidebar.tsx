import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import React, { createContext, useContext, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAccount } from './accountContext';
import { makeStyles, useColors } from './appearance';
import { showError } from './alerts';
import { MyCrew } from './MyCrew';
import { Organization } from './Organization';
import { useSettings } from './store';
import { touch, typo } from './theme';

const Menu = createContext<() => void>(() => {});
export const useSidebar = () => useContext(Menu);
export function Sidebar({ children }: React.PropsWithChildren) {
  const [page, setPage] = useState<'menu' | 'company' | 'crew'>();
  const { settings } = useSettings();
  const { email, directory, signOut } = useAccount();
  const styles = useStyles();
  const c = useColors();
  const close = () => setPage(undefined);
  const go = (href: Href) => { close(); router.navigate(href); };
  const row = (icon: React.ComponentProps<typeof Ionicons>['name'], title: string, press: () => void) =>
    <Pressable accessibilityRole="button" onPress={press} style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surfaceRaised }]}>
      <Ionicons name={icon} color={c.primaryInk} size={23} /><Text style={styles.label}>{title}</Text>
    </Pressable>;
  return <Menu.Provider value={() => setPage('menu')}>
    {children}
    <Modal visible={!!page} transparent animationType="fade" onRequestClose={close}>
      {page === 'crew' && directory?.membership?.role === 'crew-boss' ? <MyCrew onClose={close} /> : page === 'company' ? <Organization onClose={close} /> :
        <View style={styles.overlay}>
          <SafeAreaView style={styles.pane}>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 6 }}>
              <View style={styles.head}>
                <Text style={styles.name}>{settings?.userName ?? 'Flagline'}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={close} style={styles.close}>
                  <Ionicons name="close" size={26} color={c.text} />
                </Pressable>
              </View>
              <Text style={styles.detail}>{email}</Text>
              {directory?.membership ? <Text style={styles.label}>{[directory.membership.companyName, directory.membership.crewName].filter(Boolean).join(' · ')}</Text> : null}
              <View style={styles.rule} />
              {directory?.membership?.role === 'crew-boss' ? <>
                {row('layers-outline', 'Blocks', () => go('/boss'))}
                {row('people-outline', 'My crew', () => setPage('crew'))}
              </> : <>
                {row('play-circle-outline', 'Start planting', () => go('/planter/log'))}
                {row('documents-outline', 'Plans', () => go('/planter'))}
                {row('calendar-outline', 'Previous days', () => go('/planter/days'))}
                {row('stats-chart-outline', 'Statistics', () => go('/planter/stats'))}
              </>}
              <View style={styles.rule} />
              {email ? row('people-outline', 'Organization', () => setPage('company')) : null}
              {row('settings-outline', 'Settings', () => go('/settings'))}
              {row('log-out-outline', 'Sign out', () => {
                close();
                router.dismissTo('/');
                signOut().catch(e => showError('Could not switch accounts', e));
              })}
            </ScrollView>
          </SafeAreaView>
          <Pressable accessibilityLabel="Dismiss menu" accessibilityRole="button" onPress={close} style={{ flex: 1 }} />
        </View>}
    </Modal>
  </Menu.Provider>;
}
const useStyles = makeStyles(c => ({
  overlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,12,8,0.48)' },
  pane: { backgroundColor: c.bg, width: '84%', maxWidth: 370 },
  head: { flexDirection: 'row', alignItems: 'center' },
  close: { height: touch.min, width: touch.min, justifyContent: 'center', alignItems: 'center' },
  name: { ...typo.largeTitle, color: c.text, flex: 1 },
  detail: { ...typo.subhead, color: c.textMuted },
  label: { ...typo.label, color: c.text },
  rule: { height: 1, backgroundColor: c.borderLight, marginVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
}));
