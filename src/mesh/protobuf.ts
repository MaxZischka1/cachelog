import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { Admin, Mesh, Portnums, Telemetry } from '@meshtastic/protobufs';

export const NODES_ONLY_NONCE = 69421;
export const BROADCAST = 0xffffffff;

/** Pairing broadcast. Not encrypted to a peer, so receivers must treat it as hostile. Direct range only. */
export function broadcastPacket(id: number, payload: Uint8Array) {
  return toBinary(Mesh.ToRadioSchema, create(Mesh.ToRadioSchema, {
    payloadVariant: { case: 'packet', value: {
      to: BROADCAST, id, wantAck: false, hopLimit: 0,
      payloadVariant: { case: 'decoded', value: { portnum: Portnums.PortNum.PRIVATE_APP, payload } },
    } },
  }));
}

const utf8Prefix = (value: string, maxBytes: number) => {
  let out = '';
  let used = 0;
  for (const ch of value) {
    const n = new TextEncoder().encode(ch).length;
    if (used + n > maxBytes) break;
    out += ch;
    used += n;
  }
  return out;
};

export interface ContactInput {
  node: number;
  key: Uint8Array;
  longName: string;
  shortName: string;
}

/**
 * Local admin message asking our own node to hold a peer's key. manuallyVerified is set because a
 * person checked the short code (or typed a key from the other radio), and the radio then refuses
 * unverified updates of that key. The radio does not reply, so success is only known by reading
 * the node list back.
 */
export function addContactPacket(local: number, id: number, contact: ContactInput) {
  const admin = toBinary(Admin.AdminMessageSchema, create(Admin.AdminMessageSchema, {
    payloadVariant: { case: 'addContact', value: {
      nodeNum: contact.node, manuallyVerified: true,
      user: {
        id: `!${contact.node.toString(16).padStart(8, '0')}`,
        longName: utf8Prefix(contact.longName, 39), shortName: utf8Prefix(contact.shortName, 4),
        publicKey: contact.key,
      },
    } },
  }));
  return toBinary(Mesh.ToRadioSchema, create(Mesh.ToRadioSchema, {
    payloadVariant: { case: 'packet', value: {
      to: local, id, wantAck: false,
      payloadVariant: { case: 'decoded', value: { portnum: Portnums.PortNum.ADMIN_APP, payload: admin } },
    } },
  }));
}

export function configRequest(id: number) {
  return toBinary(Mesh.ToRadioSchema, create(Mesh.ToRadioSchema, {
    payloadVariant: { case: 'wantConfigId', value: id },
  }));
}

export function directPacket(to: number, key: Uint8Array, id: number, payload: Uint8Array) {
  return toBinary(Mesh.ToRadioSchema, create(Mesh.ToRadioSchema, {
    payloadVariant: { case: 'packet', value: {
      to, id, publicKey: key, pkiEncrypted: true, wantAck: true,
      priority: Mesh.MeshPacket_Priority.RELIABLE,
      payloadVariant: { case: 'decoded', value: { portnum: Portnums.PortNum.PRIVATE_APP, payload } },
    } },
  }));
}

export function readRadio(bytes: Uint8Array) {
  return fromBinary(Mesh.FromRadioSchema, bytes).payloadVariant;
}

export function readRadioBattery(port: number, payload: Uint8Array): number | undefined {
  if (port !== Portnums.PortNum.TELEMETRY_APP) return;
  try {
    const { variant } = fromBinary(Telemetry.TelemetrySchema, payload);
    if (variant.case === 'deviceMetrics') return variant.value.batteryLevel;
  } catch {
    // Optional telemetry must never interrupt assignment delivery.
  }
}
