import React, { useState } from 'react';
import { showError } from './alerts';
import { shareBackup } from './backupIO';
import { Button } from './Button';
import { useImportFlow } from './hooks/useImportFlow';
import { Body, Muted, Section } from './Section';
import { useStore } from './store';
import { withProgress } from './taskProgress';

/** Settings: back up this phone to one file, and restore from one. */
export function BackupSection() {
  const store = useStore();
  const flow = useImportFlow();
  const [busy, setBusy] = useState(false);

  const backUp = async () => {
    setBusy(true);
    try {
      await withProgress('Starting the backup…', (report) => shareBackup(store, report));
    } catch (e) {
      showError('Could not make the backup', e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="Backup">
      <Body>One file with every block on this phone: plans and their history, unpublished drafts, the full log and the map pictures.</Body>
      <Muted>
        Keep this file private. It contains crew details, locations, account identifiers and work records in plain text. It excludes sign-in credentials, radio keys and downloaded background tiles.
      </Muted>
      <Button title="Back up this phone" variant="secondary" subtitle="Opens the share sheet: AirDrop it or save it to Files" busy={busy} onPress={backUp} />
      <Muted>A backup only protects you once the file is off this phone. Cachelog cannot tell whether you sent or saved it.</Muted>
      <Button title="Restore from a backup" variant="secondary" busy={flow.busy} onPress={flow.pick} />
      <Muted>
        Sign in with the same account, workspace and role to restore on a new phone. Restoring adds missing records and keeps existing data. Older backups without account details cannot be restored.
      </Muted>
    </Section>
  );
}
