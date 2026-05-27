// Atlas Dynamic Worker Spawning — architecture spec and type definitions.
// Atlas may PROPOSE new workers. Humans must APPROVE before activation.
// New workers always start with executionEnabled: false and no tools.
// This file defines the spawn request schema only — no active implementation.

import type { BrainTier } from "./atlas-brain-routing";
import type { AutonomyLevel, WorkerStatus } from "./atlas-workers";

export type SpawnApprovalStatus =
  | "DRAFT"          // Atlas has proposed, not yet submitted for review
  | "PENDING_REVIEW" // Submitted to human review queue
  | "APPROVED"       // Human approved — worker can be created
  | "REJECTED"       // Human rejected — worker will not be created
  | "ACTIVE"         // Worker exists and is registered
  | "EXPIRED";       // Proposal expired without human action

export interface WorkerSpawnRequest {
  id:                  string;
  requestedAt:         string;   // ISO timestamp
  requestedBy:         string;   // "atlas" or a worker id
  reason:              string;   // Why is this worker needed?
  missingCapability:   string;   // What can no existing worker do?
  proposedName:        string;   // e.g., "Video Production Agent"
  proposedId:          string;   // e.g., "video-production-agent"
  proposedDepartment:  string;
  proposedRole:        string;
  proposedSkills:      string[];
  proposedOutputs:     string[];
  proposedRestrictions:string[];
  proposedBrainTier:   BrainTier;
  proposedAutonomy:    AutonomyLevel;
  proposedCharter: {
    identityName:     string;
    callSign:         string;
    primaryDuty:      string;
    hardBoundaries:   string[];
  };
  isPermanent:         boolean;  // or temporary/task-scoped
  expiresAt?:          string;   // ISO timestamp if temporary
  approvalStatus:      SpawnApprovalStatus;
  approvedBy?:         string;   // human who approved
  approvedAt?:         string;
  rejectedReason?:     string;
  notes:               string;
}

// Spawn guardrail rules — enforced before any worker creation:
export const SPAWN_GUARDRAILS = [
  "New worker must have a complete charter before first use",
  "executionEnabled starts at false — human must explicitly enable",
  "toolsAllowed starts empty — each tool requires separate approval",
  "New worker may only perform dry-runs until execution gate opened",
  "Permanent workers require higher approval threshold than temporary",
  "Worker IDs must be unique and follow kebab-case naming convention",
  "Proposed brain tier must match the worker's task complexity profile",
  "Atlas may propose but never self-approve worker spawning",
] as const;

// Example spawn request template for documentation:
export const EXAMPLE_SPAWN_REQUEST: Omit<WorkerSpawnRequest, "id" | "requestedAt"> = {
  requestedBy:          "atlas",
  reason:               "No current worker handles video production briefs — content-agent is text-only",
  missingCapability:    "Video script writing, storyboard planning, and YouTube SEO optimisation",
  proposedName:         "Video Production Agent",
  proposedId:           "video-production-agent",
  proposedDepartment:   "Content",
  proposedRole:         "Specialist",
  proposedSkills:       ["Video scriptwriting", "Storyboard planning", "YouTube SEO", "Thumbnail brief writing"],
  proposedOutputs:      ["Video scripts", "Storyboard outlines", "YouTube metadata drafts"],
  proposedRestrictions: ["No video rendering", "No direct YouTube upload", "Draft-only outputs until gate approved"],
  proposedBrainTier:    "LOW_COST",
  proposedAutonomy:     "SUPERVISED",
  proposedCharter: {
    identityName:   "Nova Reels",
    callSign:       "VIDEO",
    primaryDuty:    "Draft video production plans, scripts, and metadata for human-led video creation.",
    hardBoundaries: ["No real video upload", "No platform login", "Draft-only until gate approved"],
  },
  isPermanent:          true,
  approvalStatus:       "DRAFT",
  notes:                "Triggered by frequency of video-related mission requests",
};

export function validateSpawnRequest(req: Partial<WorkerSpawnRequest>): string[] {
  const errors: string[] = [];
  if (!req.proposedName?.trim())             errors.push("proposedName is required");
  if (!req.proposedId?.trim())               errors.push("proposedId is required");
  if (!req.reason?.trim())                   errors.push("reason is required");
  if (!req.missingCapability?.trim())        errors.push("missingCapability is required");
  if (!req.proposedCharter?.identityName)    errors.push("charter.identityName is required");
  if (!req.proposedCharter?.primaryDuty)     errors.push("charter.primaryDuty is required");
  if (!req.proposedCharter?.hardBoundaries?.length) errors.push("charter.hardBoundaries must have at least one entry");
  if (!req.proposedBrainTier)               errors.push("proposedBrainTier is required");
  if (!/^[a-z0-9-]+$/.test(req.proposedId ?? "")) errors.push("proposedId must be kebab-case");
  return errors;
}
