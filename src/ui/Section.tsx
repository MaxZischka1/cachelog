import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyles, useColors } from './appearance';
import { radii, spacing, typo } from './theme';

export function Section({ title, children, right, style }: { title: string; children?: React.ReactNode; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.section, style]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

export function EmptyState({ title, message, icon, children }: { title: string; message?: string; icon?: React.ComponentProps<typeof Ionicons>['name']; children?: React.ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      {icon ? (
        <View style={styles.emptyIcon}>
          <Ionicons name={icon} size={30} color={colors.primaryInk} />
        </View>
      ) : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      {message ? <Text style={styles.emptyMessage}>{message}</Text> : null}
      {children}
    </View>
  );
}

/** Label/value row for briefs and summaries. Large value text. */
export function InfoRow({ label, value, big }: { label: string; value: string; big?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, big && styles.rowValueBig]}>{value}</Text>
    </View>
  );
}

export function Muted({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.muted}>{children}</Text>;
}

export function Body({ children, bold }: { children: React.ReactNode; bold?: boolean }) {
  const styles = useStyles();
  return <Text style={[styles.body, bold && styles.bold]}>{children}</Text>;
}

/** Small pill for flags/warnings in lists. */
export function Flag({ text, tone = 'warning' }: { text: string; tone?: 'warning' | 'ok' | 'info' }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={[styles.flag, tone === 'ok' ? styles.flagOk : tone === 'info' ? styles.flagInfo : styles.flagWarn]}>
      {tone === 'warning' ? <Ionicons name="warning" size={14} color={colors.warning} /> : null}
      <Text style={styles.flagText}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  section: { gap: spacing.md, marginBottom: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...typo.headline, color: colors.text },
  empty: { alignItems: 'center', padding: spacing.xl, gap: spacing.md },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  emptyTitle: { ...typo.headline, color: colors.text, textAlign: 'center' },
  emptyMessage: { ...typo.body, color: colors.textMuted, textAlign: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.md, paddingVertical: spacing.xs },
  rowLabel: { ...typo.body, color: colors.textMuted, flexShrink: 0 },
  rowValue: { ...typo.label, color: colors.text, flexShrink: 1, textAlign: 'right' },
  rowValueBig: { ...typo.display },
  muted: { ...typo.subhead, color: colors.textMuted },
  body: { ...typo.body, color: colors.text },
  bold: { fontWeight: '700' },
  flag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 4, borderWidth: 1 },
  flagWarn: { backgroundColor: colors.warningBg, borderColor: colors.warning },
  flagOk: { backgroundColor: colors.okBg, borderColor: colors.ok },
  flagInfo: { backgroundColor: colors.secondary, borderColor: colors.borderLight },
  flagText: { ...typo.subhead, fontWeight: '700', color: colors.text },
}));
