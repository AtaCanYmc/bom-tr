import {
  DEFAULT_SETTINGS,
  SUPPORTED_LOCALES,
  STOCK_STATUSES,
  type BomProject,
  type ExtensionSettings,
  type Locale,
  type WorkspaceBomItem,
} from './bom.ts';
import { validateBomItem } from './validator.ts';

export const CURRENT_WORKSPACE_SCHEMA_VERSION = 2;

export interface PersistedWorkspace {
  schemaVersion: number;
  updatedAt: string;
  projects: BomProject[];
  activeProjectId: string;
  settings: ExtensionSettings;
}

export interface WorkspaceBackupPayload extends PersistedWorkspace {
  format: 'bomtr-workspace-backup';
  exportedAt: string;
}

export type WorkspaceMigrationResult =
  | { ok: true; workspace: PersistedWorkspace; migratedFrom: number | null }
  | { ok: false; error: string; futureVersion?: true };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSettings(raw: unknown): ExtensionSettings {
  if (!isRecord(raw)) return { ...DEFAULT_SETTINGS };
  const localeRaw = raw.locale;
  const locale: Locale =
    typeof localeRaw === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(localeRaw)
      ? (localeRaw as Locale)
      : DEFAULT_SETTINGS.locale;
  const theme = raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : DEFAULT_SETTINGS.theme;
  const delay =
    typeof raw.batchTabDelayMs === 'number' && Number.isFinite(raw.batchTabDelayMs)
      ? Math.max(150, Math.min(2000, Math.round(raw.batchTabDelayMs)))
      : DEFAULT_SETTINGS.batchTabDelayMs;

  return {
    apiBaseUrl:
      typeof raw.apiBaseUrl === 'string' && raw.apiBaseUrl.trim().length > 0
        ? raw.apiBaseUrl.trim()
        : DEFAULT_SETTINGS.apiBaseUrl,
    deliveryDestination:
      typeof raw.deliveryDestination === 'string' && raw.deliveryDestination.trim().length > 0
        ? raw.deliveryDestination.trim()
        : DEFAULT_SETTINGS.deliveryDestination,
    currency:
      typeof raw.currency === 'string' && raw.currency.trim().length > 0
        ? raw.currency.trim().toUpperCase()
        : DEFAULT_SETTINGS.currency,
    batchTabDelayMs: delay,
    theme,
    locale,
  };
}

function isValidWorkspaceItem(item: unknown): item is WorkspaceBomItem {
  if (!isRecord(item)) return false;
  if (typeof item.id !== 'string' || !item.id) return false;
  if (validateBomItem(item.bom).length > 0 || !Array.isArray(item.candidates)) return false;
  if (item.selectedCandidateId !== null && typeof item.selectedCandidateId !== 'string') return false;
  if (typeof item.selectionLocked !== 'boolean') return false;
  return item.candidates.every((candidate) => isRecord(candidate) &&
    [candidate.id, candidate.store, candidate.title, candidate.currency, candidate.url, candidate.observedAt]
      .every((value) => typeof value === 'string') &&
    (candidate.unitPrice === null || (typeof candidate.unitPrice === 'number' && Number.isFinite(candidate.unitPrice))) &&
    (STOCK_STATUSES as readonly unknown[]).includes(candidate.stockStatus) &&
    ['dom-capture', 'robo-api', 'manual'].includes(String(candidate.source)) &&
    typeof candidate.verifiedByUser === 'boolean');
}

function normalizeProjects(raw: unknown): BomProject[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  const valid: BomProject[] = [];

  for (const entry of raw) {
    if (!isRecord(entry)) return [];
    if (typeof entry.id !== 'string' || !entry.id.trim()) return [];
    if (!Array.isArray(entry.items) || !entry.items.every(isValidWorkspaceItem)) return [];
    const items = entry.items;

    valid.push({
      id: entry.id,
      name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : 'BOM',
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : now,
      updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : now,
      currency:
        typeof entry.currency === 'string' && entry.currency.trim()
          ? entry.currency.trim().toUpperCase()
          : undefined,
      freeShippingThreshold:
        typeof entry.freeShippingThreshold === 'number' &&
        Number.isFinite(entry.freeShippingThreshold) &&
        entry.freeShippingThreshold >= 0
          ? entry.freeShippingThreshold
          : entry.freeShippingThreshold === null
            ? null
            : undefined,
      items,
    });
  }

  return valid;
}

// Upgrades legacy v1 (unversioned) records to v2 and rejects corrupt or unsupported future schemas.
export function migrateWorkspace(raw: unknown): WorkspaceMigrationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: 'Çalışma alanı kaydı geçerli bir JSON nesnesi değil.' };
  }

  const rawVersion = raw.schemaVersion;
  if (rawVersion !== undefined) {
    if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 1) {
      return { ok: false, error: 'Geçersiz schemaVersion alanı.' };
    }
    if (rawVersion > CURRENT_WORKSPACE_SCHEMA_VERSION) {
      return {
        ok: false,
        futureVersion: true,
        error: `Desteklenmeyen çalışma alanı sürümü (v${rawVersion}). Eklentiyi güncelleyin.`,
      };
    }
  }

  const sourceVersion = rawVersion ?? 1;
  const projects = normalizeProjects(raw.projects);
  if (projects.length === 0) {
    return { ok: false, error: 'Çalışma alanında geçersiz proje, BOM kalemi veya aday bulundu.' };
  }

  const activeProjectId =
    typeof raw.activeProjectId === 'string' && projects.some((p) => p.id === raw.activeProjectId)
      ? raw.activeProjectId
      : projects[0]!.id;

  const workspace: PersistedWorkspace = {
    schemaVersion: CURRENT_WORKSPACE_SCHEMA_VERSION,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    projects,
    activeProjectId,
    settings: normalizeSettings(raw.settings),
  };

  return {
    ok: true,
    workspace,
    migratedFrom: sourceVersion < CURRENT_WORKSPACE_SCHEMA_VERSION ? sourceVersion : null,
  };
}

export function serializeWorkspaceBackup(
  state: Pick<PersistedWorkspace, 'projects' | 'activeProjectId' | 'settings'>,
): string {
  const now = new Date().toISOString();
  const payload: WorkspaceBackupPayload = {
    format: 'bomtr-workspace-backup',
    schemaVersion: CURRENT_WORKSPACE_SCHEMA_VERSION,
    exportedAt: now,
    updatedAt: now,
    projects: state.projects,
    activeProjectId: state.activeProjectId,
    settings: normalizeSettings(state.settings),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceBackup(rawJson: string): WorkspaceMigrationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: `Yedek JSON ayrıştırılamadı: ${err instanceof Error ? err.message : 'geçersiz sözdizimi'}`,
    };
  }

  if (isRecord(parsed) && parsed.format !== undefined && parsed.format !== 'bomtr-workspace-backup') {
    return { ok: false, error: 'Desteklenmeyen yedek dosyası biçimi.' };
  }

  return migrateWorkspace(parsed);
}

export interface PersistenceQueue<T> {
  enqueue(snapshot: T): Promise<void>;
  flush(): Promise<void>;
}

// Serializes async writes and coalesces intermediate snapshots so rapid mutations never write out of order.
export function createPersistenceQueue<T>(
  writer: (snapshot: T) => Promise<void>,
  onError?: (err: unknown) => void,
): PersistenceQueue<T> {
  let inFlight: Promise<void> | null = null;
  let pending: T | null = null;
  let hasPending = false;

  const drain = async (first: T): Promise<void> => {
    let next = first;
    try {
      for (;;) {
        try {
          await writer(next);
        } catch (err) {
          onError?.(err);
        }
        if (!hasPending) return;
        next = pending as T;
        pending = null;
        hasPending = false;
      }
    } finally {
      inFlight = null;
    }
  };

  return {
    enqueue(snapshot: T): Promise<void> {
      if (inFlight) {
        pending = snapshot;
        hasPending = true;
      } else {
        inFlight = Promise.resolve().then(() => drain(snapshot));
      }
      return inFlight;
    },
    async flush(): Promise<void> {
      while (inFlight) {
        await inFlight;
      }
    },
  };
}
