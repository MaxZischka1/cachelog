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
        Not in it: radio pairings and keys, this phone's name, role and ID, and the background map tiles you downloaded. Map pictures are left out only if they add up to over 100 MB, and you are asked first.
      </Muted>
      <Button title="Back up this phone" variant="secondary" subtitle="Opens the share sheet: AirDrop it or save it to Files" busy={busy} onPress={backUp} />
      <Muted>A backup only protects you once the file is off this phone. Cachelog cannot tell whether you sent or saved it.</Muted>
      <Button title="Restore from a backup" variant="secondary" busy={flow.busy} onPress={flow.pick} />
      <Muted>
        Restoring only adds what this phone is missing. Nothing is replaced or deleted, and this phone keeps its own name, role and ID. On a new phone, set up first (planters: pick your own name in the plan), then restore. Your own bag-ups from the old phone then go out with "Send my day" and the radio.
      </Muted>
    </Section>
  );
}
