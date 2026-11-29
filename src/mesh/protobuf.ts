import { create, fromBinary, toBinary } from '@bufbuild/protobuf';
import { Mesh, Portnums, Telemetry } from '@meshtastic/protobufs';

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
