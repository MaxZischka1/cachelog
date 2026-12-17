import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from './Button';
import { TextField } from './NumberField';
import { makeStyles } from './appearance';
import { radii, spacing, typo } from './theme';

/**
 * Page-sheet modal with a title bar, scrollable body and pinned action buttons.
 * `half` keeps the top of the screen visible (a map stays in view while a shape is named).
 * `hideClose` drops the header Close when the actions already end the sheet (one Done).
 */
export function Sheet({
  visible,
  title,
  onClose,
  children,
  actions,
  half,
  hideClose,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  actions?: React.ReactNode;
  half?: boolean;
  hideClose?: boolean;
}) {
  const styles = useStyles();
  const body = (
    <>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {hideClose && actions ? null : <Button title="Close" variant="ghost" size="small" onPress={onClose} />}
      </View>
      <ScrollView style={half ? styles.halfScroll : styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </>
  );
  if (half) {
    return (
      <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
        <KeyboardAvoidingView style={styles.halfRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={styles.halfBackdrop} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} />
          <SafeAreaView style={styles.halfCard} edges={['bottom', 'left', 'right']}>{body}</SafeAreaView>
        </KeyboardAvoidingView>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {body}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

/** Cross-platform text prompt (Alert.prompt is iOS-only). Used for void reasons etc. */
export function TextPromptSheet({
  visible,
  title,
  message,
  placeholder,
  confirmLabel = 'OK',
  destructive,
  onCancel,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  message?: string;
  placeholder?: string;
  confirmLabel?: string;
  destructive?: boolean;
  onCancel: () => void;
  onSubmit: (text: string) => void;
}) {
  const styles = useStyles();
  const [text, setText] = useState('');
  useEffect(() => {
    if (visible) setText('');
  }, [visible]);
  return (
    <Sheet
      visible={visible}
      title={title}
      onClose={onCancel}
      actions={
        <Button
          title={confirmLabel}
          variant={destructive ? 'danger' : 'primary'}
          disabled={text.trim().length === 0}
          onPress={() => onSubmit(text.trim())}
        />
      }
    >
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <TextField value={text} onChangeText={setText} placeholder={placeholder} autoFocus />
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  flex: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  title: { ...typo.title3, color: colors.text, flexShrink: 1 },
  body: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  actions: { padding: spacing.lg, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderLight },
  message: { ...typo.body, color: colors.text },
  halfRoot: { flex: 1, justifyContent: 'flex-end' },
  // The map stays readable above the sheet: a light dim, not a blackout.
  halfBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.18)' },
  halfCard: { maxHeight: '62%', backgroundColor: colors.bg, borderTopLeftRadius: radii.card, borderTopRightRadius: radii.card, overflow: 'hidden' },
  halfScroll: { flexGrow: 0, flexShrink: 1 },
}));
