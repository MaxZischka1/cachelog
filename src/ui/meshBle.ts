import { fromByteArray, toByteArray } from 'base64-js';
import { BleManager, type Device, type Subscription } from 'react-native-ble-plx';
import type { MeshGatt } from '../mesh/session';
import { SERVICE_UUID } from '../mesh/session';

export interface ScannedRadio {
  id: string;
  name: string;
}

let manager: BleManager | null = null;
const getManager = () => (manager ??= new BleManager());

/** Scan only for Meshtastic's advertised service. Stop scanning before connecting. */
export async function scanRadios(onRadio: (radio: ScannedRadio) => void, onError: (error: Error) => void) {
  const ble = getManager();
  const state = await ble.state();
  if (state !== 'PoweredOn') throw new Error(`Bluetooth is ${state.toLowerCase()}`);
  await ble.startDeviceScan([SERVICE_UUID], { scanMode: 1 }, (error, device) => {
    if (error) {
      onError(error);
      return;
    }
    if (device) onRadio({ id: device.id, name: device.name || device.localName || 'Meshtastic radio' });
  });
  return () => { void ble.stopDeviceScan(); };
}

export interface RadioConnection {
  device: Device;
  gatt: MeshGatt;
  close(): Promise<void>;
}

/** Connect one selected radio and expose the Meshtastic GATT service to MeshSession. */
export async function connectRadio(
  id: string,
  onDisconnected: (error: Error) => void,
): Promise<RadioConnection> {
  const ble = getManager();
  const device = await ble.connectToDevice(id, { timeout: 15_000 });
  try {
    const ready = await device.discoverAllServicesAndCharacteristics();
    const services = await ble.servicesForDevice(id);
    if (!services.some((service) => service.uuid.toLowerCase() === SERVICE_UUID)) {
      throw new Error('This device does not expose the Meshtastic service');
    }
    try { await ble.requestMTUForDevice(id, 512); } catch { /* iOS negotiates MTU automatically. */ }

    let disconnectSubscription: Subscription | undefined = ble.onDeviceDisconnected(id, (error) => {
      onDisconnected(error ?? new Error('Radio disconnected'));
    });
    let closed = false;
    const gatt: MeshGatt = {
      async read(characteristic) {
        const value = await ble.readCharacteristicForDevice(id, SERVICE_UUID, characteristic);
        if (!value.value) return new Uint8Array();
        return toByteArray(value.value);
      },
      async write(characteristic, data) {
        await ble.writeCharacteristicWithResponseForDevice(id, SERVICE_UUID, characteristic, fromByteArray(data));
      },
      async subscribe(characteristic, wake) {
        const subscription = ble.monitorCharacteristicForDevice(id, SERVICE_UUID, characteristic, (error, value) => {
          if (error) onDisconnected(error);
          else if (value?.value) wake();
        });
        return () => subscription.remove();
      },
    };
    return {
      device: ready,
      gatt,
      async close() {
        if (closed) return;
        closed = true;
        disconnectSubscription?.remove();
        disconnectSubscription = undefined;
        await ble.cancelDeviceConnection(id).catch(() => undefined);
      },
    };
  } catch (error) {
    await ble.cancelDeviceConnection(id).catch(() => undefined);
    throw error;
  }
}
