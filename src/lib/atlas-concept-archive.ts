// Atlas Mission Concept Archive — localStorage only
// No DB write. No server write. No external sync. No execution.

export const ARCHIVE_STORAGE_KEY = "atlas.missionConceptArchive.v1";
export const ARCHIVE_MAX_RECORDS  = 25;

export type PlanningStage =
  | "IN_PROGRESS"
  | "SIGNED_OFF"
  | "EXPORTED";

export interface ArchivePipelineSnapshot {
  output:   string;
  decision: string;
}

export interface ArchiveSafetyFlags {
  executionEnabled:       false;
  toolsConnected:         false;
  workerRuntimeConnected: false;
  externalActionsEnabled: false;
  gateStillLocked:        true;
}

export interface MissionConceptArchiveRecord {
  id:                          string;
  savedAt:                     string;
  conceptName:                 string;
  rawIdea?:                    string;
  readinessScore:              number;
  readinessStatus:             string;
  planningStage:               PlanningStage;
  blueprintSnapshot:           unknown;
  departmentDraftsCount:       number;
  synthesisSnapshot:           ArchivePipelineSnapshot;
  executionBlueprintSnapshot:  ArchivePipelineSnapshot;
  taskBoardSnapshot:           ArchivePipelineSnapshot;
  workerBriefsSnapshot:        ArchivePipelineSnapshot;
  toolAccessReviewSnapshot:    ArchivePipelineSnapshot;
  executionGateReviewSnapshot: ArchivePipelineSnapshot;
  signOffManifestSnapshot?:    unknown;
  safetyFlags:                 ArchiveSafetyFlags;
}

export function loadMissionConceptArchive(): MissionConceptArchiveRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ARCHIVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as MissionConceptArchiveRecord[];
  } catch {
    return [];
  }
}

export function saveMissionConceptArchive(records: MissionConceptArchiveRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // localStorage full or unavailable — silently fail
  }
}

export function addMissionConceptArchiveRecord(record: MissionConceptArchiveRecord): void {
  const current = loadMissionConceptArchive();
  // Remove any existing record with the same id (idempotent save)
  const deduped = current.filter(r => r.id !== record.id);
  // Prepend new record, cap at MAX
  const next = [record, ...deduped].slice(0, ARCHIVE_MAX_RECORDS);
  saveMissionConceptArchive(next);
}

export function deleteMissionConceptArchiveRecord(id: string): void {
  const current = loadMissionConceptArchive();
  saveMissionConceptArchive(current.filter(r => r.id !== id));
}

export function clearMissionConceptArchive(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(ARCHIVE_STORAGE_KEY);
  } catch {
    // silently fail
  }
}

export interface MissionConceptArchiveSummary {
  recordCount:           number;
  maxRecords:            number;
  newestSavedAt:         string | null;
  oldestSavedAt:         string | null;
  newestConceptName:     string | null;
  oldestConceptName:     string | null;
  averageReadinessScore: number;
  signedOffCount:        number;
  exportedCount:         number;
  inProgressCount:       number;
  storageEstimateBytes:  number;
  storageEstimateKb:     number;
}

export function getMissionConceptArchiveSummary(): MissionConceptArchiveSummary {
  const records = loadMissionConceptArchive();

  if (records.length === 0) {
    return {
      recordCount: 0, maxRecords: ARCHIVE_MAX_RECORDS,
      newestSavedAt: null, oldestSavedAt: null,
      newestConceptName: null, oldestConceptName: null,
      averageReadinessScore: 0,
      signedOffCount: 0, exportedCount: 0, inProgressCount: 0,
      storageEstimateBytes: 0, storageEstimateKb: 0,
    };
  }

  const sorted          = [...records].sort((a, b) => a.savedAt < b.savedAt ? 1 : -1);
  const newest          = sorted[0];
  const oldest          = sorted[sorted.length - 1];
  const totalScore      = records.reduce((sum, r) => sum + r.readinessScore, 0);
  const rawJson         = (() => { try { return JSON.stringify(records); } catch { return ""; } })();
  const storageBytes    = rawJson.length;

  return {
    recordCount:           records.length,
    maxRecords:            ARCHIVE_MAX_RECORDS,
    newestSavedAt:         newest.savedAt,
    oldestSavedAt:         oldest.savedAt,
    newestConceptName:     newest.conceptName,
    oldestConceptName:     oldest.conceptName,
    averageReadinessScore: Math.round(totalScore / records.length),
    signedOffCount:        records.filter(r => r.planningStage === "SIGNED_OFF").length,
    exportedCount:         records.filter(r => r.planningStage === "EXPORTED").length,
    inProgressCount:       records.filter(r => r.planningStage === "IN_PROGRESS").length,
    storageEstimateBytes:  storageBytes,
    storageEstimateKb:     Math.round(storageBytes / 1024 * 10) / 10,
  };
}
