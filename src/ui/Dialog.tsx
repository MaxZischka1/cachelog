import React, { useSyncExternalStore } from 'react';
import { Alert as NativeAlert, Modal, Platform, ScrollView, Text, View, type AlertButton, type AlertOptions } from 'react-native';
import { makeStyles } from './appearance';
import { Button } from './Button';
import { radii, spacing, typo } from './theme';

interface Dialog {
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
}

const queue: Dialog[] = [];
const listeners = new Set<() => void>();
const current = () => queue[0];
const notify = () => listeners.forEach((fn) => fn());
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Web's Alert is a no-op, and Android discards any buttons beyond the third. */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
    if (Platform.OS === 'ios' || (Platform.OS === 'android' && (buttons?.length ?? 0) <= 3)) {
      NativeAlert.alert(title, message, buttons, options);
      return;
    }
    queue.push({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options });
    notify();
  },
  prompt: NativeAlert.prompt,
};

export function DialogHost() {
  const dialog = useSyncExternalStore(subscribe, current, current);
  const styles = useStyles();
  if (!dialog) return null;

  function finish(button?: AlertButton) {
    // Ignore a double tap or a late dismissal after another dialog has opened.
    if (!dialog || current() !== dialog) return;
    queue.shift();
    notify();
    if (button) button.onPress?.();
    else dialog.options?.onDismiss?.();
  }
  const cancel = dialog.buttons.find((b) => b.style === 'cancel');
  const actions = dialog.buttons.filter((b) => b !== cancel);
  return (
    <Modal transparent visible animationType={Platform.OS === 'web' ? 'none' : 'fade'} onRequestClose={() => finish(cancel)}>
      <View style={styles.scrim}>
        <View style={styles.panel} accessibilityViewIsModal>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            <Text accessibilityRole="header" style={styles.title}>{dialog.title}</Text>
            {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}
            {actions.map((button, i) => (
              <Button key={i} title={button.text ?? 'OK'} onPress={() => finish(button)}
                variant={button.style === 'destructive' ? 'danger' : actions.length === 1 ? 'primary' : 'secondary'} />
            ))}
          </ScrollView>
          {cancel && <Button title={cancel.text ?? 'Cancel'} onPress={() => finish(cancel)} variant="ghost" />}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  scrim: { flex: 1, backgroundColor: 'rgba(5,18,15,0.58)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  panel: { width: '100%', maxWidth: 440, maxHeight: '85%', borderRadius: radii.card, backgroundColor: colors.bg, padding: spacing.sm },
  body: { padding: spacing.md, gap: spacing.md },
  title: { ...typo.title3, color: colors.text },
  message: { ...typo.body, color: colors.textMuted },
}));
