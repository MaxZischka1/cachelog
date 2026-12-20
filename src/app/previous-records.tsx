import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { today } from '../core/plan';
import { previousUpdatesFile, type PreviousBlock, type PreviousWorkspace } from '../core/previousWorkspaces';
import { LOG_FILE_EXTENSION, serializeLogFile } from '../core/tally';
import { openSqliteStore } from '../db';
import { useAccount } from '../ui/accountContext';
import { showError } from '../ui/alerts';
import { shareTextFile } from '../ui/files';
import { fmtDay, safeFileName } from '../ui/format';
import { usePreviousWorkspaces } from '../ui/hooks/usePreviousWorkspaces';
import { List, ListRow } from '../ui/List';
import { Screen } from '../ui/Screen';
import { EmptyState, Muted, Section } from '../ui/Section';

const entries = (n: number) => `${n} entr${n === 1 ? 'y' : 'ies'}`;

function heading(w: PreviousWorkspace) {
  const role = w.legacy ? 'Before sign-in' : w.role === 'crew-boss' ? 'Crew boss' : 'Planter';
  const days = w.firstDay === w.lastDay ? fmtDay(w.firstDay) : `${fmtDay(w.firstDay)} – ${fmtDay(w.lastDay)}`;
  return `${role} · ${days}`;
}

/** Entries left in an earlier crew or role. Each block is sent as a crew update file to the crew boss of that time. */
export default function PreviousRecordsScreen() {
  const { userId } = useAccount();
  const scan = usePreviousWorkspaces();
  const [busy, setBusy] = useState<string | null>(null);

  async function share(w: PreviousWorkspace, b: PreviousBlock) {
    setBusy(w.file + b.blockId);
    try {
      const { file, blockName, userName } = await previousUpdatesFile(w.file, await openSqliteStore(w.file), userId, b.blockId);
      await shareTextFile(`${safeFileName(userName)}-${safeFileName(blockName)}-${today()}${LOG_FILE_EXTENSION}`, serializeLogFile(file), {
        mimeType: 'application/json', UTI: 'com.cachelog.file', dialogTitle: 'Send earlier entries',
      });
    } catch (e) {
      showError('Could not share these entries', e);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Records from a previous crew' }} />
      {!scan ? <ActivityIndicator /> : !scan.found.length ? (
        <EmptyState icon="archive-outline" title="No earlier records" message="Entries from an earlier crew or role on this phone would appear here." />
      ) : (
        <>
          <Muted>
            You logged these on this phone before your crew or role changed. They can’t sync from your current crew.
            Send each block to the crew boss you had then: they open the file to add your entries. The originals stay on this phone.
          </Muted>
          {scan.found.map(w => (
            <Section key={w.file} title={heading(w)}>
              <List>
                {w.blocks.map(b => (
                  <ListRow key={b.blockId} icon="share-outline" title={b.name || 'Unnamed block'}
                    subtitle={[entries(b.entries), b.unsent ? `${b.unsent} not sent online` : null].filter(Boolean).join(' · ')}
                    disabled={busy !== null} onPress={() => { void share(w, b); }}
                    accessory={busy === w.file + b.blockId ? <ActivityIndicator /> : undefined} />
                ))}
              </List>
            </Section>
          ))}
        </>
      )}
      {scan?.unreadable ? <Muted>{scan.unreadable === 1 ? 'One older records file' : `${scan.unreadable} older records files`} on this phone could not be opened. Nothing was deleted.</Muted> : null}
    </Screen>
  );
}
