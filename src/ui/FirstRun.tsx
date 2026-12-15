import React from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { makeStyles } from './appearance';
import { useAccount } from './accountContext';
import { Button } from './Button';
import { Ridgeline } from './Ridgeline';
import { Screen } from './Screen';
import { SetupForm } from './SetupForm';
import { spacing, typo } from './theme';

type FirstRunProps = Pick<React.ComponentProps<typeof SetupForm>, 'save' | 'onSaved'> & { openingFile?: boolean };

/** Keep the incoming file on the open route while first-time users choose their identity. */
export function FirstRun({ save, onSaved, openingFile }: FirstRunProps) {
  const { email, signOut } = useAccount();
  const short = useWindowDimensions().height < 740;
  const styles = useStyles();
  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <Screen style={styles.content}>
        <Ridgeline height={short ? 118 : 180} />
        <View style={styles.form}>
          <Text accessibilityRole="header" style={styles.title}>Cachelog</Text>
          <Text style={styles.body}>{openingFile ? 'Set up your name and role to open the file.' : 'Plan the block and track your trees offline.'}</Text>
          <SetupForm current={null} save={save} onSaved={onSaved} />
          <Button variant="ghost" title={email ? 'Sign out' : 'Sign in with email'} onPress={() => void signOut()} />
        </View>
      </Screen>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 0, gap: 0, paddingBottom: spacing.lg, maxWidth: 620, width: '100%', alignSelf: 'center' },
  form: { padding: 20, gap: spacing.lg },
  title: { ...typo.largeTitle, fontSize: 40, letterSpacing: -1.6, color: colors.text },
  body: { ...typo.body, color: colors.textMuted, marginTop: -12, marginBottom: 4 },
}));
