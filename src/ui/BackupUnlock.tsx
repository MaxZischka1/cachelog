import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { decryptBackup } from '../core/backupCrypto';
import { useColors } from './appearance';
import { Button } from './Button';
import { TextField } from './NumberField';
import { Muted, Section } from './Section';
import { paint } from './taskProgress';

type Unlock = (text: string) => Promise<string | null>;
type Request = { text: string; resolve: (value: string | null) => void };
const Context = createContext<Unlock | null>(null);

export function useBackupUnlock() {
  const unlock = useContext(Context);
  if (!unlock) throw new Error('Missing backup prompt');
  return unlock;
}

// Opening a file replaces the incoming route before reading it. Keep the prompt
// alive across that navigation, and cancel when the workspace closes.
export function BackupUnlockHost({ children }: React.PropsWithChildren) {
  const request = useRef<Request | null>(null);
  const active = useRef(true);
  const [current, setCurrent] = useState<Request | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current?.resolve(null);
      request.current = null;
    };
  }, []);
  const unlock = useCallback<Unlock>(async text => {
    if (!active.current) return null;
    if (request.current) throw new Error('Finish opening the previous backup first.');
    return new Promise(resolve => {
      request.current = { text, resolve };
      setCurrent(request.current);
    });
  }, []);
  return <Context.Provider value={unlock}>
    {children}
    {current && <UnlockPrompt text={current.text} finish={value => {
      if (request.current !== current) return;
      request.current = null;
      setCurrent(null);
      current.resolve(value);
    }} />}
  </Context.Provider>;
}

function UnlockPrompt({ text, finish }: { text: string; finish: (value: string | null) => void }) {
  const colors = useColors();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(true);
  const result = useRef<string | null>(null);
  const close = (value: string | null) => {
    // Wait for iOS to dismiss the modal before presenting the restore alert.
    if (Platform.OS === 'ios') {
      result.current = value;
      setVisible(false);
    } else finish(value);
  };
  const submit = async () => {
    if (busy || !password) return;
    setBusy(true);
    setError('');
    try {
      await paint();
      close(await decryptBackup(text, password));
    } catch (e) {
      setPassword('');
      setError(e instanceof Error ? e.message : 'Check your passphrase and backup file, then try again.');
      setBusy(false);
    }
  };
  return <Modal visible={visible} onDismiss={() => finish(result.current)} onRequestClose={() => { if (!busy) close(null); }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 24, maxWidth: 540, width: '100%', alignSelf: 'center' }}>
          <Section title="Unlock backup">
            <Muted>Use the passphrase you chose when saving this file. You can review the contents before restoring.</Muted>
            <TextField label="Backup passphrase" autoFocus secureTextEntry autoCorrect={false} autoCapitalize="none"
              autoComplete="off" editable={!busy} value={password} onChangeText={setPassword} onSubmitEditing={submit} />
            {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
            <Button title={busy ? 'Unlocking…' : 'Unlock backup'} busy={busy} disabled={!password} onPress={submit} />
            <Button title="Cancel" variant="ghost" disabled={busy} onPress={() => close(null)} />
          </Section>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
