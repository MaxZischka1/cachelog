/**
 * Shared domain types. Every module builds on these; change them only in integration.
 *
 * Two data flows:
 *  - The PLAN flows down (crew boss -> planters) as numbered, immutable PlanVersions.
 *  - The LOG flows up (planters/crew boss -> crew boss/office) as add-only LogEntries.
 */

export type ID = string;
/** [longitude, latitude] in WGS84 degrees (GeoJSON order). */
export type LngLat = [number, number];
/** Species code as used on contract, e.g. "Sx", "Pl", "Fd". */
export type Species = string;
/** ISO date YYYY-MM-DD (local planting day). */
export type DayString = string;
/** ISO timestamp. */
export type Timestamp = string;

export interface SpeciesCount {
  species: Species;
  count: number;
}

// ---------- Block (stable for a contract) ----------

export interface EmergencyInfo {
  musterPoint?: LngLat;
  helipad?: LngLat;
  evacRoute?: string;
  nearestHospital?: string;
  radioChannel?: string;
  notes?: string;
}

/** A georeferenced raster shown under the plan (imported GeoTIFF / GeoPDF render). */
export interface RasterLayer {
  id: ID;
  kind: 'raster';
  name: string;
  /** Local file URI of a PNG/JPEG the map can draw. */
  imageUri: string;
  /** Corners: top-left, top-right, bottom-right, bottom-left. */
  corners: [LngLat, LngLat, LngLat, LngLat];
  opacity?: number;
}

/** Imported vector reference data (block boundary, roads, streams). Not part of the plan. */
export interface VectorLayer {
  id: ID;
  kind: 'vector';
  name: string;
  /** GeoJSON FeatureCollection, stored as-is. */
  geojson: GeoJSONFeatureCollection;
}

export type MapLayer = RasterLayer | VectorLayer;

export interface Block {
  id: ID;
  name: string;
  contract?: string;
  licensee?: string;
  /** Price per tree in cents, by species. */
  pricesCents: Record<Species, number>;
  emergency: EmergencyInfo;
  layers: MapLayer[];
  createdAt: Timestamp;
  /**
   * The crew boss's radio, so planters can pair by tapping their own radio instead of typing IDs.
   * Optional and additive: older plan files omit it and older apps ignore it. Never trusted
   * beyond what the plan file itself is trusted for.
   */
  bossRadio?: BossRadioIdentity;
}

export interface BossRadioIdentity {
  /** Meshtastic node number as lowercase hex, no prefix. */
  node: string;
  /** 32-byte X25519 public key, lowercase hex. */
  publicKey: string;
}

// ---------- Plan content ----------

export interface Planter {
  id: ID;
  name: string;
}

export interface Cache {
  id: ID;
  name: string;
  position: LngLat;
  /** Planned trees at this cache. */
  trees: SpeciesCount[];
  notes?: string;
}

export interface Prescription {
  densityPerHa?: number;
  spacingM?: number;
  species?: Species[];
}

export interface Piece {
  id: ID;
  name: string;
  /** Closed ring not required; first point is not repeated. */
  polygon: LngLat[];
  prescription?: Prescription;
  notes?: string;
}

export interface Assignment {
  planterId: ID;
  pieceId?: ID;
  cacheId?: ID;
}

export interface Hazard {
  id: ID;
  kind: 'point' | 'area';
  /** One point for 'point', a ring for 'area'. */
  geometry: LngLat[];
  note: string;
}

export interface SketchMark {
  id: ID;
  kind: 'treeline' | 'arrow' | 'freehand' | 'label';
  path: LngLat[];
  label: string;
}

export interface PlanContent {
  blockId: ID;
  /** The planting day this plan is for. */
  day: DayString;
  planters: Planter[];
  caches: Cache[];
  pieces: Piece[];
  assignments: Assignment[];
  hazards: Hazard[];
  sketch?: SketchMark[];
  notes?: string;
}

/** Immutable once published. */
export interface PlanVersion {
  blockId: ID;
  version: number; // 1, 2, 3 ... per block
  parentVersion: number | null;
  publishedAt: Timestamp;
  author: string;
  message?: string;
  /** true when published via quick publish (single mid-day change). */
  quick?: boolean;
  content: PlanContent;
}

/** Local, editable. At most one per block. */
export interface Draft {
  blockId: ID;
  baseVersion: number | null;
  content: PlanContent;
  updatedAt: Timestamp;
}

export type PlanChangeKind =
  | 'cache-added' | 'cache-removed' | 'cache-moved' | 'cache-trees' | 'cache-renamed' | 'cache-notes'
  | 'piece-added' | 'piece-removed' | 'piece-reshaped' | 'piece-renamed' | 'piece-prescription' | 'piece-notes'
  | 'planter-added' | 'planter-removed' | 'planter-renamed'
  | 'assignment-changed' | 'assignment-added' | 'assignment-removed'
  | 'hazard-added' | 'hazard-removed' | 'hazard-changed'
  | 'sketch-added' | 'sketch-removed' | 'sketch-changed'
  | 'day-changed' | 'notes-changed';

export interface PlanChange {
  kind: PlanChangeKind;
  /** Plain-language sentence for the Review screen, e.g. "Cache 3 moved 200 m E". */
  text: string;
  /** IDs of the entities involved, for highlighting on the map. */
  ids: ID[];
}

/** The file shared by AirDrop / share sheet. */
export interface PlanFile {
  format: 'cachelog-plan';
  formatVersion: 1;
  block: Block;
  version: PlanVersion;
  exportedAt: Timestamp;
  /**
   * Raster map images, base64 PNG keyed by RasterLayer id. imageUri in the block is a path on the
   * sender's phone, so the receiver writes these out and rewrites imageUri. Optional: older files and
   * plans without raster layers omit it.
   */
  images?: Record<ID, string>;
  /** Crew pins (and their resolutions) known to the sender, so the whole crew sees the same pins. */
  pins?: LogEntry[];
}

/**
 * A suggested plan change sent to whoever publishes the plan (a second crew boss, a foreman).
 * Like a pull request: it never changes the published plan by itself.
 */
export interface PlanSuggestion {
  format: 'cachelog-suggestion';
  formatVersion: 1;
  blockId: ID;
  blockName: string;
  /** The published version the suggestion was drafted on (null: nothing was published yet). */
  baseVersion: number | null;
  author: string;
  message?: string;
  createdAt: Timestamp;
  content: PlanContent;
}

// ---------- Log (add-only) ----------

interface LogBase {
  id: ID;
  blockId: ID;
  day: DayString;
  createdAt: Timestamp;
  deviceId: string;
  author: string;
}

/** Trees actually dropped at a cache (truck/heli delivery). */
export interface CacheDropEntry extends LogBase {
  type: 'cache-drop';
  cacheId: ID;
  trees: SpeciesCount[];
}

/** A planter bags up trees from a cache. */
export interface BagUpEntry extends LogBase {
  type: 'bagup';
  planterId: ID;
  cacheId: ID;
  trees: SpeciesCount[];
}

/** Trees planted (end-of-day tally), the number that gets paid. */
export interface TallyEntry extends LogBase {
  type: 'tally';
  planterId: ID;
  pieceId: ID;
  trees: SpeciesCount[];
  /**
   * Tree prices (cents, by species) in effect when this tally was saved, so a later change to the
   * block's prices does not change pay already tallied. Absent on older entries: those use the
   * block's prices (see tallyPricesCents).
   */
  pricesCents?: Record<Species, number>;
}

export type PieceStatus = 'not-started' | 'in-progress' | 'complete';

export interface PieceStatusEntry extends LogBase {
  /** Present when a planter created this update on their own phone. */
  planterId?: ID;
  type: 'piece-status';
  pieceId: ID;
  status: PieceStatus;
}

/** Cancels an earlier entry. Entries are never edited or deleted. */
export interface VoidEntry extends LogBase {
  type: 'void';
  targetId: ID;
  reason: string;
}

/**
 * What a crew pin is about. Pins are how anyone on the crew (planter or boss) puts something on
 * the shared map without editing the plan: "wasps here", "this cache is nearly out", "can't plant this".
 */
export type PinKind = 'hazard' | 'cache-low' | 'need-trees' | 'unplantable' | 'access' | 'done' | 'question' | 'note';

export interface PinEntry extends LogBase {
  /** Present when a planter created this update on their own phone. */
  planterId?: ID;
  type: 'pin';
  kind: PinKind;
  position: LngLat;
  note?: string;
  /** Cache or piece the pin is about, when it was dropped from one. */
  cacheId?: ID;
  pieceId?: ID;
}

/** Marks a pin as dealt with. The pin stays in the log; it just stops showing as open. */
export interface PinResolvedEntry extends LogBase {
  /** Present when a planter created this update on their own phone. */
  planterId?: ID;
  type: 'pin-resolved';
  pinId: ID;
  note?: string;
}

export interface PlanReadEntry extends LogBase {
  type: 'plan-read';
  planterId: ID;
  version: number;
  publishedAt: Timestamp;
}

export type LogEntry = PlanReadEntry | CacheDropEntry | BagUpEntry | TallyEntry | PieceStatusEntry | VoidEntry | PinEntry | PinResolvedEntry;

// ---------- Minimal GeoJSON ----------

export interface GeoJSONGeometry {
  type: 'Point' | 'LineString' | 'Polygon' | 'MultiPoint' | 'MultiLineString' | 'MultiPolygon';
  coordinates: any;
}
export interface GeoJSONFeature {
  type: 'Feature';
  geometry: GeoJSONGeometry | null;
  properties: Record<string, any> | null;
  id?: string | number;
}
export interface GeoJSONFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJSONFeature[];
}

// ---------- Device settings ----------

export type Role = 'crew-boss' | 'planter';

export interface ConfirmedRadioAssignment extends Assignment {
  pieceId: ID;
  blockId: ID;
  cacheId: ID;
  baselinePublishedAt: Timestamp;
  version: number;
  digest: string;
}

export interface PlanterRadioPair {
  blockId: ID;
  planterId: ID;
  localId: string;
  peerId: string;
  peerPublicKey: string;
  radioId?: string;
  radioName?: string;
  /** Set while a join request is out and the crew boss has not allowed this radio yet. */
  awaitingBoss?: boolean;
}

export interface BossRadioPair {
  blockId: ID;
  localId: string;
  radioId: string;
  radioName: string;
}

export interface RadioBagReceipt {
  blockId: ID;
  planterId: ID;
  entryId: ID;
  digest: string;
}

export interface CrewRadioPeer {
  blockId: ID;
  planterId: ID;
  peerId: string;
  peerPublicKey: string;
}

export interface RadioAssignmentReceipt {
  blockId: ID;
  planterId: ID;
  version: number;
  publishedAt: Timestamp;
}

/** What a planter's phone reported holding, over an authenticated radio message. Not a person confirming. */
export interface RadioPlanReport {
  blockId: ID;
  planterId: ID;
  version: number;
  publishedAt: Timestamp;
  /** When the boss phone heard the report. */
  heardAt: Timestamp;
}

export type RadioDeliveryStatus = 'pending' | 'delivered' | 'confirmed';

export interface RadioDispatch extends RadioAssignmentReceipt {
  node: number;
  peerKeyHex: string;
  scope: string;
  digest: string;
  status: RadioDeliveryStatus;
}

/** Another phone of this same planter whose bag-ups were restored here. Only counts while planterId matches. */
export interface FormerDevice {
  deviceId: string;
  planterId: ID;
}

export interface DeviceSettings {
  accountId?: string;
  workspaceId?: string;
  deviceId: string;
  userName: string;
  role: Role;
  /** When role is planter: which planter in the plan this phone belongs to. */
  planterId?: ID;
  activeBlockId?: ID;
  /** Planter phones only: older phones of this planter, so restored bag-ups still go out as this planter's own. */
  formerDevices?: FormerDevice[];
  confirmedRadioAssignment?: ConfirmedRadioAssignment;
  planterRadioPair?: PlanterRadioPair;
  bossRadioPair?: BossRadioPair;
  crewRadioPeers?: CrewRadioPeer[];
  radioAssignmentReceipts?: RadioAssignmentReceipt[];
  radioPlanReports?: RadioPlanReport[];
  /** Day or night colours on this phone; unset follows the phone. */
  appearance?: 'day' | 'night' | 'system';
}
