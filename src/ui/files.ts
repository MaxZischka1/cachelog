import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Write text to a cache file and open the share sheet (AirDrop, Files, Mail...). */
export async function shareTextFile(fileName: string, content: string, opts: { mimeType: string; UTI?: string; dialogTitle?: string }): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([content], { type: opts.mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType: opts.mimeType, UTI: opts.UTI, dialogTitle: opts.dialogTitle ?? fileName });
}

export interface PickedFile {
  uri: string;
  name: string;
}

async function pick(multiple: boolean): Promise<PickedFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple });
  if (res.canceled || !res.assets) return [];
  return res.assets.map((a) => ({ uri: a.uri, name: a.name }));
}

/** Opens the document picker for one file; resolves null when the user cancels. */
export async function pickFile(): Promise<PickedFile | null> {
  return (await pick(false))[0] ?? null;
}

/** Same picker, any number of files; empty when the user cancels. */
export function pickFiles(): Promise<PickedFile[]> {
  return pick(true);
}

export async function readTextFile(uri: string): Promise<string> {
  if (Platform.OS === 'web') {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Could not read the selected file.');
    return response.text();
  }
  return new File(uri).text();
}
