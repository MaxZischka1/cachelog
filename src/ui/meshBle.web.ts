export interface ScannedRadio {
  id: string;
  name: string;
}

export interface RadioConnection {
  close(): Promise<void>;
}

export async function scanRadios(): Promise<() => void> {
  throw new Error('Meshtastic Bluetooth is available in an iOS or Android development build.');
}

export async function connectRadio(): Promise<RadioConnection> {
  throw new Error('Meshtastic Bluetooth is available in an iOS or Android development build.');
}
