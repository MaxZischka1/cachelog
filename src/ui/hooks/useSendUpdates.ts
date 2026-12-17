import { signedPlanter } from '../../core/planterAccess';
import { Alert } from '../Dialog';
import { useCallback, useState } from 'react';
import { isOwnEntry } from '../../core/backup';
import { today } from '../../core/plan';
import { LOG_FILE_EXTENSION, makeLogFile, serializeLogFile } from '../../core/tally';
import type { ID } from '../../core/types';
import { showError } from '../alerts';
import { shareTextFile } from '../files';
import { safeFileName } from '../format';
import { useStore } from '../store';
import { flushLogWrites } from '../optimisticLog';
import { paint, withProgress } from '../taskProgress';

/**
 * Everything this phone (or an earlier phone of this planter, restored from a backup) has logged for the block (bag-ups, pins, piece statuses), as one file for
 * the crew boss. Sending it more than once is harmless: entries are matched by id.
 */
export function useSendUpdates(blockId: ID | undefined) {
  const store = useStore();
  const [sending, setSending] = useState(false);

  const send = useCallback(async () => {
    if (!blockId) return;
    setSending(true);
    try {
      await withProgress('Reading your day…', async (report) => {
        await flushLogWrites(); // a tap a moment ago may still be on its way to the database
        const [settings, block, log] = await Promise.all([store.getSettings(), store.getBlock(blockId), store.listLog(blockId)]);
        if (!settings || !block) throw new Error('Open a plan file first.');
        const id = signedPlanter(settings);
        if (settings.role === 'planter' && !id) throw new Error('Sign in to send your entries.');
        const mine = log.filter((e) => isOwnEntry(e, settings) &&
          (settings.role === 'crew-boss' || !('planterId' in e) || e.planterId === id));
        if (mine.length === 0) {
          Alert.alert('Nothing to send yet', 'Log a bag-up, confirm the plan or drop a pin first.');
          return;
        }
        report({ label: 'Making the file…' });
        await paint();
        const file = makeLogFile(blockId, settings.deviceId, settings.userName, mine);
        const content = serializeLogFile(file);
        report(null); // the share sheet is the person's now
        await shareTextFile(`${safeFileName(settings.userName)}-${safeFileName(block.name)}-${today()}${LOG_FILE_EXTENSION}`, content, {
          mimeType: 'application/json',
          UTI: 'com.cachelog.file',
          dialogTitle: 'Share my day',
        });
      });
    } catch (e) {
      showError('Could not send your day', e);
    } finally {
      setSending(false);
    }
  }, [blockId, store]);

  return { send, sending };
}
