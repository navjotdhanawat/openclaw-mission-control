"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { AtlasFacePresence, FaceState, AVATAR_ANIMATION_MODE } from "@/components/atlas/atlas-face-presence";
import {
  ATLAS_AVATAR_ASSET_STATUS,
  ATLAS_AVATAR_MINIMUM_READINESS,
  ATLAS_AVATAR_MANIFEST,
  ATLAS_AVATAR_CANDIDATE_MANIFEST,
  ATLAS_AVATAR_CANDIDATE_READINESS,
  LAST_CANDIDATE_PACK_REJECTION,
} from "@/lib/atlas-rigged-avatar";
import { ConstellationBackground } from "@/components/atlas/constellation-bg";
import {
  useAtlasVoice, VoiceState,
  VOICE_PROVIDER, voiceStateLabel, voiceStateColor,
} from "@/components/atlas/use-atlas-voice";
import {
  Bot, Zap, Shield, Activity, Rocket, CheckCircle2,
  Clock, AlertTriangle, TrendingUp, Cpu, Database, Network,
  ChevronRight, Send, Terminal, Mic, FileText, Download, Square,
  Lightbulb,
} from "lucide-react";
import {
  WORKER_REGISTRY,
  type Worker,
  workerStatusColor,
  workerStatusBg,
  charterCompleteness,
} from "@/lib/atlas-workers";
import {
  WORKER_BRAIN_POLICIES,
  getWorkerBrainPolicy,
  brainTierMeta,
  allBrainPoliciesAssigned,
} from "@/lib/atlas-brain-routing";
import {
  ATLAS_INTEGRATIONS,
  type IntegrationState,
  integrationStateColor,
  integrationStateBg,
} from "@/lib/atlas-integrations";
import {
  RUNTIME_SANDBOX_COMPONENTS,
  RUNTIME_SANDBOX_READINESS,
  RUNTIME_PERMISSION_RULES,
  getRuntimePermissionSummary,
  runtimeStatusColor,
  riskLevelColor,
  type RuntimePermissionRule,
  type RuntimeDryRunStatus,
  type RuntimeDryRunDecision,
  type RuntimeDryRunAuditRecord,
} from "@/lib/atlas-runtime-sandbox";
import {
  type MissionConceptArchiveRecord,
  type ArchivePipelineSnapshot,
  loadMissionConceptArchive,
  addMissionConceptArchiveRecord,
  deleteMissionConceptArchiveRecord,
  getMissionConceptArchiveSummary,
  clearMissionConceptArchive,
  ARCHIVE_MAX_RECORDS,
} from "@/lib/atlas-concept-archive";

// ── Worker registry ──────────────────────────────────────────────
// Source of truth is src/lib/atlas-workers.ts — imported above.
// WORKER_REGISTRY replaces the old static WORKERS array.

const THOUGHT_STREAM = [
  "Monitoring mission pipeline for new intake...",
  "All approval gates nominal. 0 blocked actions.",
  "Research Agent on standby — awaiting task dispatch.",
  "Builder Agent pre-loaded with AI Work Factory context.",
  "No external actions pending. Local-only mode active.",
  "Chief Officer: ready to receive idea intake.",
  "Reviewing mission queue — 0 active, 0 in review.",
  "System telemetry nominal. All workers responsive.",
  "Knowledge base synchronized. Context layers intact.",
  "Atlas operational. Awaiting your command.",
  "Scan complete — no anomalies detected.",
  "Memory substrate stable. Session context preserved.",
  "Approval gate audit: all gates closed. Awaiting triggers.",
  "Worker registry: 17 agents registered, 1 active.",
  "Mission Control infrastructure healthy.",
];

type FeedEntry = { time: string; type: string; msg: string };

function ts(offsetMs = 0): string {
  const d = new Date(Date.now() - offsetMs);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

function makeInitialFeed(): FeedEntry[] {
  return [
    { time: ts(8000), type: "System",  msg: "Atlas Mission Control initialized." },
    { time: ts(7500), type: "System",  msg: "Worker registry loaded — 17 agents registered." },
    { time: ts(7000), type: "Agent",   msg: "Chief Officer: online and ready." },
    { time: ts(6500), type: "System",  msg: "Approval gates armed. External actions blocked." },
    { time: ts(5000), type: "System",  msg: "AI provider configured. Streaming mode active." },
    { time: ts(3500), type: "System",  msg: "Session memory initialized. Context window ready." },
    { time: ts(2000), type: "System",  msg: "Atlas presence layer operational." },
  ];
}

const PERIODIC_ENTRIES: Omit<FeedEntry, "time">[] = [
  { type: "System", msg: "Heartbeat nominal — all processes responsive." },
  { type: "System", msg: "Approval gate audit: 0 pending actions." },
  { type: "System", msg: "Session memory intact. Context layers stable." },
  { type: "System", msg: "No external actions pending. Local-only mode." },
  { type: "System", msg: "Worker registry: 17 registered, 1 active." },
];

// ── Mission Queue types & helpers ───────────────────────────────

type MissionStatus = "PLANNING" | "READY_FOR_REVIEW" | "BLOCKED" | "SIMULATED";
type MissionStage  = "Idea Intake" | "Research" | "Strategy" | "Build" | "Review" | "Launch" | "Growth";
type MissionPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

interface Mission {
  id:            number;
  title:         string;
  sourceCommand: string;
  status:        MissionStatus;
  stage:         MissionStage;
  priority:      MissionPriority;
  createdAt:     string;
}

// DB-backed pipeline mission (returned by GET /api/missions)
interface DbMission {
  id:          string;
  name:        string;
  description: string;
  status:      string;
  created_at:  string;
  updated_at:  string;
}

// Client-side shape for GET /api/atlas/dry-run-reviews (simulated already boolean)
interface DryRunReviewRow {
  id:           string;
  mission_id:   string;
  mission_name: string;
  worker_id:    string;
  worker_name:  string;
  review_state: string;
  review_note:  string;
  draft_text:   string;
  provider:     string;
  model:        string;
  simulated:    boolean;
  created_at:   string;
}

// Per-worker result inside a multi-worker dry-run sequence
type SequenceWorkerStatus = "PENDING" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";

interface SequencePreview {
  assignment:  WorkerAssignment;
  worker:      Worker;
  output:      string;
  status:      SequenceWorkerStatus;
  provider:    string;
  model:       string;
  simulated:   boolean;
  error?:      string;
  reviewState: DryRunReviewState;
}

// ── Business Idea Intake types ────────────────────────────────────

type BusinessRiskLevel      = "LOW" | "MEDIUM" | "HIGH";
type BusinessViabilityStage = "EARLY_CONCEPT" | "NEEDS_RESEARCH" | "PROMISING" | "HIGH_RISK";
type BlueprintApproval      = "REFINE" | "RESEARCH_FIRST" | "READY_FOR_DRY_RUN_DELEGATION";
type BlueprintPriority      = "LOW" | "MEDIUM" | "HIGH";

interface DepartmentDelegation {
  workerId:          string;
  workerName:        string;
  department:        string;
  reason:            string;
  questionsToAnswer: string[];
  expectedOutput:    string;
  priority:          BlueprintPriority;
}

type BlueprintDeptStatus = "PENDING" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";

interface BlueprintDeptPreview {
  dept:      DepartmentDelegation;
  output:    string;
  status:    BlueprintDeptStatus;
  provider:  string;
  model:     string;
  simulated: boolean;
  error?:    string;
  review:    DryRunReviewState;
}

interface BusinessConceptBlueprint {
  id:                     string;
  rawIdea:                string;
  conceptName:            string;
  oneLineSummary:         string;
  targetCustomer:         string;
  problem:                string;
  proposedSolution:       string;
  revenueHypothesis:      string;
  riskLevel:              BusinessRiskLevel;
  viabilityStage:         BusinessViabilityStage;
  recommendedDepartments: DepartmentDelegation[];
  atlasQuestions:         string[];
  approvalRecommendation: BlueprintApproval;
  createdAt:              string;
}

function parsePipelineDesc(desc: string) {
  const stage     = desc.match(/^Stage:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const priority  = desc.match(/^Priority:\s*(.+)$/m)?.[1]?.trim() ?? null;
  const asgMatch  = desc.match(/^APPROVED ASSIGNMENTS \((\d+)\)/m);
  const asgCount  = asgMatch ? parseInt(asgMatch[1], 10) : null;
  const fromAtlas = desc.includes("Origin: Atlas Mission Control");
  return { stage, priority, asgCount, fromAtlas };
}

// ── Execution Gate contract ──────────────────────────────────────

type GateCheckState    = "PENDING" | "LOCKED" | "REVIEWED";
type DryRunReviewState = "NOT_REVIEWED" | "REVIEWED" | "NEEDS_REVISION";
type SynthesisStatus      = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type SynthesisDecision    = "NOT_REVIEWED" | "APPROVED_DIRECTION" | "NEEDS_REVISION" | "REJECTED";
type ExecBlueprintStatus   = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type ExecBlueprintDecision = "NOT_REVIEWED" | "APPROVED_FOR_PLANNING" | "NEEDS_REVISION" | "REJECTED";
type TaskBoardStatus        = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type TaskBoardDecision      = "NOT_REVIEWED" | "APPROVED_FOR_PLANNING" | "NEEDS_REVISION" | "REJECTED";
type WorkerBriefsStatus       = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type WorkerBriefsDecision     = "NOT_REVIEWED" | "APPROVED_FOR_PLANNING" | "NEEDS_REVISION" | "REJECTED";
type ToolAccessReviewStatus   = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type ToolAccessReviewDecision = "NOT_REVIEWED" | "APPROVED_FOR_PLANNING" | "NEEDS_REVISION" | "REJECTED";
type ExecGateReviewStatus     = "IDLE" | "STREAMING" | "DONE" | "FAILED" | "CANCELLED";
type ExecGateReviewDecision   = "NOT_REVIEWED" | "APPROVED_FOR_PLANNING" | "NEEDS_REVISION" | "REJECTED";
type SignOffStatus             = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

interface SignOffEntry {
  id:               string;
  statement:        string;
  requiredPhrase:   string;
  confirmedPhrase:  string;
  confirmedAt:      string;
}

interface HumanSignOffManifest {
  status:                  SignOffStatus;
  completedAt?:            string;
  conceptName?:            string;
  signOffs:                SignOffEntry[];
  executionEnabled:        false;
  toolsConnected:          false;
  workerRuntimeConnected:  false;
  externalActionsEnabled:  false;
  gateStillLocked:         true;
}

interface GateCheck {
  label: string;
  state: GateCheckState;
}

interface ExecutionGate {
  state:            "LOCKED";
  executionAllowed: false;
  missionCount:     number;
  checks:           GateCheck[];
  blockedReasons:   string[];
}

function buildExecutionGate(missionCount: number, dryRunReviewed = false): ExecutionGate {
  return {
    state:            "LOCKED",
    executionAllowed: false,
    missionCount,
    checks: [
      { label: "Human approval confirmed",     state: "PENDING"                               },
      { label: "Worker runtime connected",      state: "LOCKED"                                },
      { label: "Execution policy enabled",      state: "LOCKED"                                },
      { label: "Tool permissions configured",   state: "LOCKED"                                },
      { label: "Dry-run output reviewed",       state: dryRunReviewed ? "REVIEWED" : "PENDING" },
      { label: "External side effects blocked", state: "LOCKED"                                },
    ],
    blockedReasons: [
      "executionEnabled: false on all 17 workers",
      "No worker runtime connected",
      "Execution policy not activated",
    ],
  };
}

function detectMissionIntent(cmd: string): boolean {
  const c = cmd.toLowerCase().trim();
  // Exclude questions and system queries
  if (/^(status|help|workers|clear|test|what|who|when|why|how)\b/.test(c)) return false;
  if (c.endsWith("?") && c.length < 80) return false;
  // Include build/create/launch intents and idea statements
  return /\b(build|create|launch|make|develop|start|design|ship|product|app|tool|service|business|idea|project|platform|feature|mvp|saas|startup|booking|marketplace|dashboard|workflow)\b/.test(c);
}

function extractMissionTitle(cmd: string): string {
  const cleaned = cmd
    .replace(/^atlas[,.]?\s+/i, "")
    .replace(/^(i want to|i need to|let'?s|we (should|need to|want to)|can you|please|help me|build me|create me)\s+/i, "")
    .trim();
  const capped = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  return capped.length > 44 ? capped.slice(0, 44) + "…" : capped;
}

function determineStage(cmd: string): MissionStage {
  const c = cmd.toLowerCase();
  if (/\b(research|investigate|analyz|discover|explore|scout)\b/.test(c)) return "Research";
  if (/\b(strateg|plan|roadmap|architect)\b/.test(c)) return "Strategy";
  if (/\b(build|develop|code|implement|engineer|program)\b/.test(c)) return "Build";
  if (/\b(launch|ship|deploy|release|go.?live)\b/.test(c)) return "Launch";
  if (/\b(review|test|check|validate|audit|qa)\b/.test(c)) return "Review";
  if (/\b(grow|market|scale|promot|advert)\b/.test(c)) return "Growth";
  return "Idea Intake";
}

function determinePriority(cmd: string): MissionPriority {
  const c = cmd.toLowerCase();
  if (/\b(urgent|asap|critical|immediately|now)\b/.test(c)) return "URGENT";
  if (/\b(important|high.priority|must|need)\b/.test(c)) return "HIGH";
  if (/\b(maybe|someday|eventually|low.priority|explore)\b/.test(c)) return "LOW";
  return "MEDIUM";
}

// ── Worker Assignment types & delegation logic ───────────────────

type AssignmentStatus =
  | "SUGGESTED"            // created but not yet reviewed
  | "WAITING_APPROVAL"     // flagged — needs human approval before it can be ready
  | "APPROVED"             // human approved (transitional — advances to READY_FOR_EXECUTION)
  | "READY_FOR_EXECUTION"  // cleared — will execute when execution is enabled globally
  | "REJECTED"             // human rejected — will not proceed
  | "EXECUTION_DISABLED";  // fallback / always-blocked state

interface WorkerAssignment {
  id:               string;
  missionId:        number;
  workerId:         string;
  title:            string;
  status:           AssignmentStatus;
  requiresApproval: boolean;
  executionEnabled: boolean; // always false — master kill switch
}

function matchWorkersToMission(cmd: string): string[] {
  const c    = cmd.toLowerCase();
  const ids  = new Set<string>();

  if (/\b(build|develop|code|implement|engineer|program|app|software|saas|platform|mvp|tool|feature|website|dashboard)\b/.test(c)) {
    ids.add("product-manager"); ids.add("architect-agent"); ids.add("developer-agent"); ids.add("qa-agent");
  }
  if (/\b(launch|ship|deploy|release|go.?live|publish|rollout)\b/.test(c)) {
    ids.add("devops-agent"); ids.add("marketing-agent"); ids.add("sales-agent");
  }
  if (/\b(market|campaign|brand|content|social|promot|growth|viral|audience|seo|ads|advert)\b/.test(c)) {
    ids.add("marketing-agent"); ids.add("content-agent"); ids.add("design-agent");
  }
  if (/\b(research|analyz|investigate|scout|intelligence|discover|explore|benchmark|competi|survey)\b/.test(c)) {
    ids.add("research-agent"); ids.add("data-analyst");
  }
  if (/\b(strateg|plan|roadmap|vision|objective|goal|direct|priorit)\b/.test(c)) {
    ids.add("chief-strategy-officer"); ids.add("product-manager");
  }
  if (/\b(financ|revenue|money|cost|budget|fund|invest|profit|mrr|arr|pricing|unit.?econom|forecast)\b/.test(c)) {
    ids.add("financial-agent"); ids.add("chief-strategy-officer");
  }
  if (/\b(legal|contract|terms|privacy|gdpr|compliance|regulation|law|liabilit|ip|trademark)\b/.test(c)) {
    ids.add("legal-agent");
  }
  if (/\b(design|ui|ux|visual|brand|logo|style|identit|figma|wireframe|mockup|prototype)\b/.test(c)) {
    ids.add("design-agent"); ids.add("content-agent");
  }
  if (/\b(operations|process|workflow|automat|sop|procedure|efficiency|optimiz)\b/.test(c)) {
    ids.add("operations-agent");
  }
  if (/\b(sales|pipeline|deal|prospect|outreach|crm|convert|close|quota)\b/.test(c)) {
    ids.add("sales-agent"); ids.add("customer-support-agent");
  }
  if (/\b(data|analytics|dashboard|metric|kpi|insight|measure|track|report)\b/.test(c)) {
    ids.add("data-analyst"); ids.add("research-agent");
  }
  if (/\b(business|startup|company|venture|enterprise|idea)\b/.test(c)) {
    ids.add("chief-strategy-officer");
    if (ids.size < 3) { ids.add("product-manager"); ids.add("financial-agent"); }
  }
  if (/\b(customer|support|service|help|ticket|user.?experience|onboard)\b/.test(c)) {
    ids.add("customer-support-agent"); ids.add("operations-agent");
  }

  // Atlas always orchestrates when any worker is assigned
  if (ids.size > 0) ids.add("atlas");

  // Fallback — default minimal team for unrecognised intent
  if (ids.size === 0) {
    ids.add("atlas"); ids.add("research-agent"); ids.add("chief-strategy-officer");
  }

  // Atlas first, then cap at 5 total
  const rest = Array.from(ids).filter(id => id !== "atlas");
  return ["atlas", ...rest].slice(0, 5);
}

function assignmentTitle(workerId: string, missionTitle: string): string {
  const short = missionTitle.length > 26 ? missionTitle.slice(0, 26) + "…" : missionTitle;
  const map: Record<string, string> = {
    "atlas":                  `Orchestrate: ${short}`,
    "chief-strategy-officer": `Strategic plan: ${short}`,
    "product-manager":        `Product spec: ${short}`,
    "research-agent":         `Research: ${short}`,
    "financial-agent":        `Financial model: ${short}`,
    "legal-agent":            `Legal review: ${short}`,
    "architect-agent":        `Architecture: ${short}`,
    "developer-agent":        `Implementation: ${short}`,
    "qa-agent":               `Test plan: ${short}`,
    "devops-agent":           `Deploy plan: ${short}`,
    "marketing-agent":        `GTM strategy: ${short}`,
    "sales-agent":            `Sales playbook: ${short}`,
    "content-agent":          `Content brief: ${short}`,
    "design-agent":           `Design spec: ${short}`,
    "operations-agent":       `Ops plan: ${short}`,
    "customer-support-agent": `Support playbook: ${short}`,
    "data-analyst":           `Analytics spec: ${short}`,
  };
  return map[workerId] ?? `Task: ${short}`;
}

function generateAssignments(mission: Mission): WorkerAssignment[] {
  return matchWorkersToMission(mission.sourceCommand).map((workerId) => {
    const worker      = WORKER_REGISTRY.find(w => w.id === workerId);
    const reqApproval = worker?.requiresApproval ?? true;
    return {
      id:               `${mission.id}-${workerId}`,
      missionId:        mission.id,
      workerId,
      title:            assignmentTitle(workerId, mission.title),
      // Workers that don't require approval are auto-cleared to READY_FOR_EXECUTION.
      // Workers that require approval start at WAITING_APPROVAL until Dean approves.
      status: (reqApproval ? "WAITING_APPROVAL" : "READY_FOR_EXECUTION") as AssignmentStatus,
      requiresApproval: reqApproval,
      executionEnabled: false,
    };
  });
}

// ── Business Idea Blueprint builder (deterministic, no AI) ────────

const DEPT_META: Record<string, { department: string; reason: string; questions: string[]; expectedOutput: string; priority: BlueprintPriority }> = {
  "chief-strategy-officer": {
    department:    "Strategy",
    reason:        "Define overall business direction and competitive positioning",
    questions:     ["What is the core strategic advantage?", "Who are the 3 most dangerous competitors?", "What does success look like in 12 months?"],
    expectedOutput: "Strategic positioning memo + 90-day roadmap",
    priority:      "HIGH",
  },
  "research-agent": {
    department:    "Market Research",
    reason:        "Validate market size, demand signals, and competitive landscape",
    questions:     ["Is there demonstrated demand for this?", "What is the total addressable market?", "Who is already solving this problem?"],
    expectedOutput: "Market research brief with data sources",
    priority:      "HIGH",
  },
  "product-manager": {
    department:    "Product",
    reason:        "Define product scope, feature prioritisation, and MVP boundary",
    questions:     ["What is the minimum viable product?", "What is out of scope for v1?", "What does the user journey look like?"],
    expectedOutput: "Product brief + user story map",
    priority:      "HIGH",
  },
  "financial-agent": {
    department:    "Finance",
    reason:        "Model revenue potential, cost structure, and break-even projection",
    questions:     ["What are the unit economics?", "What does month-1 cost structure look like?", "When does this break even?"],
    expectedOutput: "Financial model outline + revenue scenarios",
    priority:      "MEDIUM",
  },
  "marketing-agent": {
    department:    "Marketing",
    reason:        "Identify channels, messaging, and go-to-market strategy",
    questions:     ["Which acquisition channels make sense?", "What is the core marketing message?", "Who is the exact ICP?"],
    expectedOutput: "GTM strategy + channel plan",
    priority:      "MEDIUM",
  },
  "sales-agent": {
    department:    "Sales",
    reason:        "Design the sales motion and conversion strategy",
    questions:     ["Is this self-serve or sales-led?", "What does the sales cycle look like?", "How do we close the first 10 customers?"],
    expectedOutput: "Sales playbook outline",
    priority:      "MEDIUM",
  },
  "operations-agent": {
    department:    "Operations",
    reason:        "Map operational requirements and process design",
    questions:     ["What processes need to be built from scratch?", "What tools and systems are required?", "What are the operational bottlenecks?"],
    expectedOutput: "Operational blueprint",
    priority:      "LOW",
  },
  "developer-agent": {
    department:    "Engineering",
    reason:        "Define technical implementation path and architecture",
    questions:     ["What is the technical stack?", "What are the build vs. buy decisions?", "What is the MVP build timeline?"],
    expectedOutput: "Technical spec + build estimate",
    priority:      "HIGH",
  },
  "architect-agent": {
    department:    "Architecture",
    reason:        "Design system architecture and scalability plan",
    questions:     ["What are the core systems?", "Where are the scaling bottlenecks?", "What third-party services are required?"],
    expectedOutput: "System architecture diagram + decision log",
    priority:      "MEDIUM",
  },
  "design-agent": {
    department:    "Design",
    reason:        "Define visual identity, UI/UX direction, and brand guidelines",
    questions:     ["What is the brand personality?", "Who are 3 design references?", "What is the core user interaction pattern?"],
    expectedOutput: "Brand brief + UI/UX direction",
    priority:      "MEDIUM",
  },
  "legal-agent": {
    department:    "Legal & Compliance",
    reason:        "Identify legal and compliance requirements before build",
    questions:     ["What licences or permits are required?", "Are there data protection obligations?", "What liability exposure exists?"],
    expectedOutput: "Legal risk memo + compliance checklist",
    priority:      "HIGH",
  },
  "qa-agent": {
    department:    "Quality Assurance",
    reason:        "Define quality gates and testing strategy",
    questions:     ["What are the critical test cases?", "What is the acceptance criteria?", "How do we test before launch?"],
    expectedOutput: "Test plan outline",
    priority:      "LOW",
  },
  "devops-agent": {
    department:    "DevOps",
    reason:        "Plan deployment infrastructure and release pipeline",
    questions:     ["What is the hosting strategy?", "What CI/CD pipeline is needed?", "What monitoring is required on day 1?"],
    expectedOutput: "Infrastructure plan",
    priority:      "LOW",
  },
  "customer-support-agent": {
    department:    "Customer Success",
    reason:        "Design the customer support and onboarding experience",
    questions:     ["What does onboarding look like?", "What are the top 5 support scenarios?", "How do we measure customer satisfaction?"],
    expectedOutput: "Support playbook + onboarding flow",
    priority:      "LOW",
  },
  "data-analyst": {
    department:    "Data & Analytics",
    reason:        "Define success metrics and analytics strategy",
    questions:     ["What are the north star metrics?", "What data do we need from day 1?", "How do we measure product-market fit?"],
    expectedOutput: "Analytics framework + KPI dashboard spec",
    priority:      "MEDIUM",
  },
  "content-agent": {
    department:    "Content",
    reason:        "Define content strategy and educational/media approach",
    questions:     ["What content drives awareness?", "What is the content cadence?", "How does content support conversion?"],
    expectedOutput: "Content strategy brief",
    priority:      "LOW",
  },
};

function buildConceptBlueprint(
  rawIdea:        string,
  targetCustomer?: string,
  revenueModel?:   string,
  _urgency?:       string,
  constraints?:    string,
): BusinessConceptBlueprint {
  const c = (rawIdea + " " + (targetCustomer ?? "") + " " + (revenueModel ?? "")).toLowerCase();

  // Always-on core departments
  const deptIds = new Set<string>([
    "chief-strategy-officer", "research-agent", "product-manager",
    "financial-agent", "marketing-agent", "sales-agent", "operations-agent",
  ]);

  // Conditional keyword-based departments
  if (/\b(software|app|platform|saas|website|dashboard|tool|code|develop|engineer|build|system|api|integration|tech)\b/.test(c)) {
    deptIds.add("developer-agent"); deptIds.add("architect-agent");
  }
  if (/\b(brand|ui|ux|design|visual|identit|logo|style|figma|wireframe|look.and.feel|interface)\b/.test(c)) {
    deptIds.add("design-agent");
  }
  if (/\b(regulat|complian|health|privacy|data.protect|gdpr|legal|contract|law|liabilit|ip|trademark|hipaa|medical|pharmaceutical|insur|financ.regulat)\b/.test(c)) {
    deptIds.add("legal-agent");
  }
  if (/\b(test|qa|quality|validation|bug|error.handling|acceptance)\b/.test(c)) {
    deptIds.add("qa-agent");
  }
  if (/\b(deploy|devops|infra|hosting|cloud|server|docker|kubernetes|ci.?cd|pipeline|release)\b/.test(c)) {
    deptIds.add("devops-agent");
  }
  if (/\b(support|helpdesk|ticket|onboard|user.success|service.desk|customer.experience)\b/.test(c)) {
    deptIds.add("customer-support-agent");
  }
  if (/\b(data|analytics|metric|kpi|report|insight|measure|track|bi|dashboard.data)\b/.test(c)) {
    deptIds.add("data-analyst");
  }
  if (/\b(media|creator|education|content|blog|social.media|video|podcast|newsletter|course|publish)\b/.test(c)) {
    deptIds.add("content-agent");
  }

  // Build delegations array
  const delegations: DepartmentDelegation[] = Array.from(deptIds).map(id => {
    const worker = WORKER_REGISTRY.find(w => w.id === id) ?? WORKER_REGISTRY[0];
    const meta   = DEPT_META[id];
    return {
      workerId:          id,
      workerName:        worker.name,
      department:        meta.department,
      reason:            meta.reason,
      questionsToAnswer: meta.questions,
      expectedOutput:    meta.expectedOutput,
      priority:          meta.priority,
    };
  });

  // Risk level
  let riskLevel: BusinessRiskLevel = "MEDIUM";
  if (/\b(health|medical|pharmaceutical|hipaa|gdpr|financ.regulat|insurance|regulated|complian|law|liabilit)\b/.test(c)) {
    riskLevel = "HIGH";
  } else if (/\b(simple|small|local|solo|freelanc|consult|blog|newsletter)\b/.test(c)) {
    riskLevel = "LOW";
  }

  // Viability stage
  const hasRevenue  = /\b(subscript|saas|mrr|arr|freemium|pay.per|price|revenue|monetiz|charge|fee|commission|license)\b/.test(c);
  const hasMarket   = /\b(target|customer|market|user|audience|segment|b2b|b2c|consumer|enterprise|smb)\b/.test(c);
  let viabilityStage: BusinessViabilityStage = "EARLY_CONCEPT";
  if (riskLevel === "HIGH") {
    viabilityStage = "HIGH_RISK";
  } else if (hasRevenue && hasMarket) {
    viabilityStage = "PROMISING";
  } else if (hasRevenue || hasMarket) {
    viabilityStage = "NEEDS_RESEARCH";
  }

  // Approval recommendation
  let approvalRecommendation: BlueprintApproval = "REFINE";
  if (viabilityStage === "PROMISING" && deptIds.size >= 7) {
    approvalRecommendation = "READY_FOR_DRY_RUN_DELEGATION";
  } else if (viabilityStage === "NEEDS_RESEARCH" || viabilityStage === "HIGH_RISK") {
    approvalRecommendation = "RESEARCH_FIRST";
  }

  // Atlas questions
  const atlasQuestions: string[] = [
    "What is the single biggest assumption that, if wrong, kills this idea?",
    "Who specifically are the first 10 customers and how do you reach them?",
    "What is the minimum you need to build to test the core hypothesis?",
    "What does success look like in 30, 90, and 365 days?",
  ];
  if (deptIds.has("legal-agent")) {
    atlasQuestions.push("Have you consulted a specialist on regulatory and compliance requirements?");
  }
  if (deptIds.has("developer-agent")) {
    atlasQuestions.push("Is this build-first or validate-first? Do you need to build before testing demand?");
  }

  // Concept name — first 5 words, capitalised
  const words       = rawIdea.trim().split(/\s+/);
  const conceptName = words.length <= 6
    ? rawIdea.trim().charAt(0).toUpperCase() + rawIdea.trim().slice(1)
    : words.slice(0, 6).join(" ").charAt(0).toUpperCase() + words.slice(0, 6).join(" ").slice(1) + "…";

  const customer    = targetCustomer?.trim() || (
    /\b(b2b|business|enterprise|company|startup|agency)\b/.test(c) ? "businesses" :
    /\b(consumer|personal|individual|people|user)\b/.test(c)       ? "individuals" : "customers"
  );

  const oneLineSummary = `A ${
    viabilityStage === "PROMISING" ? "promising concept" :
    viabilityStage === "HIGH_RISK" ? "high-risk concept" :
    viabilityStage === "NEEDS_RESEARCH" ? "concept needing research" :
    "early-stage concept"
  } targeting ${customer} — ${deptIds.size} departments to evaluate.`;

  const problem = constraints?.trim()
    ? `Known constraints: ${constraints.trim()}. Full problem definition requires customer discovery.`
    : "Problem definition to be validated through research and customer discovery.";

  const proposedSolution = rawIdea.trim().length > 140
    ? rawIdea.trim().slice(0, 140) + "…"
    : rawIdea.trim();

  const revenue = revenueModel?.trim()
    ? revenueModel.trim()
    : hasRevenue
      ? "Revenue signals detected — requires financial modelling to validate."
      : "Revenue model not yet defined — financial agent should model options.";

  return {
    id:                     `blueprint-${Date.now()}`,
    rawIdea,
    conceptName,
    oneLineSummary,
    targetCustomer:         targetCustomer?.trim() || "Not specified — to be defined",
    problem,
    proposedSolution,
    revenueHypothesis:      revenue,
    riskLevel,
    viabilityStage,
    recommendedDepartments: delegations,
    atlasQuestions,
    approvalRecommendation,
    createdAt:              new Date().toISOString(),
  };
}

function makeInitialMissions(): Mission[] {
  return [
    {
      id:            1,
      title:         "AI Work Factory v1",
      sourceCommand: "Build the AI Work Factory — turn ideas into agent pipelines",
      status:        "PLANNING",
      stage:         "Strategy",
      priority:      "HIGH",
      createdAt:     ts(7200000),
    },
    {
      id:            2,
      title:         "Atlas Mission Control UI",
      sourceCommand: "Build Atlas Mission Control with real AI and streaming",
      status:        "READY_FOR_REVIEW",
      stage:         "Build",
      priority:      "URGENT",
      createdAt:     ts(3600000),
    },
    {
      id:            3,
      title:         "Open-source Stack Scout",
      sourceCommand: "Research open-source tools to replace paid SaaS stack",
      status:        "SIMULATED",
      stage:         "Review",
      priority:      "LOW",
      createdAt:     ts(1800000),
    },
  ];
}

const DEMO_MISSIONS: Mission[] = [
  {
    id:            9001,
    title:         "AI SaaS Revenue Engine",
    sourceCommand: "Build an AI-powered SaaS platform to automate the sales pipeline and drive $50k MRR",
    status:        "READY_FOR_REVIEW",
    stage:         "Build",
    priority:      "URGENT",
    createdAt:     ts(7200000),
  },
  {
    id:            9002,
    title:         "Market Intelligence Agent",
    sourceCommand: "Deploy a continuous market intelligence agent to track competitors and surface opportunities",
    status:        "PLANNING",
    stage:         "Research",
    priority:      "HIGH",
    createdAt:     ts(3600000),
  },
  {
    id:            9003,
    title:         "Autonomous Content Factory",
    sourceCommand: "Build autonomous content generation pipeline — blog, social, ads — zero human intervention",
    status:        "READY_FOR_REVIEW",
    stage:         "Launch",
    priority:      "HIGH",
    createdAt:     ts(2400000),
  },
  {
    id:            9004,
    title:         "Customer Success Automation",
    sourceCommand: "Automate customer success workflows with AI agents to reduce churn by 40%",
    status:        "PLANNING",
    stage:         "Strategy",
    priority:      "MEDIUM",
    createdAt:     ts(1800000),
  },
  {
    id:            9005,
    title:         "Competitor Benchmark Report",
    sourceCommand: "Research and benchmark top 10 AI-native competitors in our target market",
    status:        "SIMULATED",
    stage:         "Review",
    priority:      "MEDIUM",
    createdAt:     ts(900000),
  },
];

const MISSION_STORAGE_KEY   = "atlas.missionQueue.v1";
const READINESS_STORAGE_KEY = "atlas.readiness.v1";
const NOTES_STORAGE_KEY     = "atlas.notes.v1";

function isValidMission(x: unknown): x is Mission {
  if (!x || typeof x !== "object") return false;
  const m = x as Record<string, unknown>;
  return (
    typeof m.id            === "number" &&
    typeof m.title         === "string" &&
    typeof m.sourceCommand === "string" &&
    typeof m.status        === "string" &&
    typeof m.stage         === "string" &&
    typeof m.priority      === "string" &&
    typeof m.createdAt     === "string"
  );
}

function isValidReadinessItem(x: unknown): x is { label: string; pct: number } {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.label === "string" &&
    typeof r.pct   === "number" &&
    r.pct >= 0 && r.pct <= 100
  );
}

const SIMULATED_RESPONSES: Record<string, string> = {
  default:    "Atlas standing by. All systems nominal. No active tasks in pipeline.",
  research:   "Research Agent standing by. I can investigate competitors, market trends, technical approaches, or any topic you specify. Dispatch a research task to begin.",
  build:      "Builder Agent ready for deployment. Awaiting task specification. I can write code, create files, implement features, or execute technical builds inside the sandboxed environment.",
  mission:    "Mission pipeline clear. Ready to receive a new mission. Define the objective, assign a code name, and I will route it through the appropriate Atlas workers.",
  status:     "All systems nominal.\n\n• Atlas Orchestrator: ACTIVE\n• 16 workers on STANDBY\n• 0 tasks in pipeline\n• Approval gates: armed\n• External actions: blocked\n• Local-only mode: ON",
  idea:       "Idea intake received. Routing to Chief Officer for analysis and mission planning. The Chief Officer will decompose this into a structured task pipeline for the appropriate Atlas workers.",
  help:       "Available commands:\n\n  status     — System health overview\n  mission    — View mission pipeline\n  research   — Query Research Agent\n  build      — Query Builder Agent\n  idea       — Submit new idea for intake\n  workers    — Worker registry status\n\nOr describe your objective in natural language.",
  workers:    "Worker Registry (17 registered):\n\n  Atlas               — ACTIVE\n  Chief Strategy Officer — STANDBY\n  Product Manager     — STANDBY\n  Research Agent      — STANDBY\n  Financial Agent     — STANDBY\n  Legal Agent         — STANDBY\n  Architect Agent     — STANDBY\n  Developer Agent     — STANDBY\n  QA Agent            — STANDBY\n  DevOps Agent        — STANDBY\n  Marketing Agent     — STANDBY\n  Sales Agent         — STANDBY\n  Content Agent       — STANDBY\n  Design Agent        — STANDBY\n  Operations Agent    — STANDBY\n  Support Agent       — STANDBY\n  Data Analyst        — STANDBY",
};

const DEFAULT_READINESS = [
  { label: "Atlas Mission Control",   pct: 92 },
  { label: "AI Work Factory Arch.",   pct: 56 },
  { label: "Open-source Stack",       pct: 85 },
  { label: "Local Workstation",       pct: 68 },
  { label: "Commercial Launch",       pct: 73 },
  { label: "Atlas Cinematic UI",      pct: 88 },
  { label: "Atlas Safety Boundary",   pct: 94 },
  { label: "Atlas Real AI Response",  pct: 100 },
  { label: "Atlas Mission Queue",     pct: 100 },
  { label: "Atlas Local Persistence", pct: 100 },
];

// ── Streaming TTS utilities ──────────────────────────────────────

function cleanTextForSpeech(text: string): string {
  return text
    // Replace fenced code blocks with spoken placeholder
    .replace(/```[\s\S]*?```/g, " Code written on screen. ")
    // Remove inline code ticks
    .replace(/`[^`\n]+`/g, "")
    // Strip numbered-list prefixes and bullets so they read naturally
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/^\s*[-•*]\s+/gm, "")
    // Strip markdown formatting characters
    .replace(/[*_#>|]/g, "")
    // Normalise whitespace
    .replace(/\s+/g, " ")
    .trim();
}

// Returns complete sentences found in `text` and the leftover fragment.
// Requires at least 4 words per sentence to skip lone fragments like "OK." or "1."
function extractSentences(text: string): [sentences: string[], remainder: string] {
  const sentences: string[] = [];
  let pos = 0;

  // Match sentence-ending punctuation followed by whitespace
  const re = /[.!?]+\s+/g;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    const end      = m.index + m[0].length;
    const sentence = text.slice(pos, end).trim();
    const words    = sentence.split(/\s+/).filter(Boolean);

    if (words.length >= 4) {
      sentences.push(sentence);
      pos = end;
    }
    // Too short — leave pos unchanged, merge this fragment into the next sentence
  }

  return [sentences, text.slice(pos)];
}

// ── Sub-components ───────────────────────────────────────────────

function buildWorkerBrainPrompt(worker: Worker): string {
  const { charter } = worker;
  return [
    `You are ${charter.identityName} (call sign: ${charter.callSign}).`,
    `Primary duty: ${charter.primaryDuty}`,
    `Specialist brain: ${charter.specialistBrain}`,
    `Decision lens: ${charter.decisionLens.join("; ")}.`,
    `Core responsibilities: ${charter.coreResponsibilities.join("; ")}.`,
    `Hard boundaries: ${charter.hardBoundaries.join("; ")}.`,
    `Execution: DISABLED — dry-run planning only.`,
  ].join(" ");
}

function WorkerCard({ w, index, speaking = false, onSelect, assignmentState = "none" }: {
  w:               Worker;
  index:           number;
  speaking?:       boolean;
  onSelect?:       (w: Worker) => void;
  assignmentState?: "none" | "pending" | "ready";
}) {
  const isActive   = w.currentStatus === "ACTIVE";
  const isSpeaking = speaking && isActive;

  const statusLabel  = isSpeaking ? "SPEAKING" : w.currentStatus;
  const statusColor  = isSpeaking ? "#22d3ee" : isActive ? "#4ade80" : workerStatusColor(w.currentStatus);
  const statusBg     = isSpeaking ? "rgba(20,180,210,0.12)" : isActive ? "rgba(40,200,80,0.1)" : workerStatusBg(w.currentStatus);
  const statusBorder = isSpeaking ? "1px solid rgba(20,200,240,0.3)"
    : isActive ? "1px solid rgba(40,200,80,0.3)"
    : "1px solid transparent";

  const hasAssignment = assignmentState !== "none";
  const isReady       = assignmentState === "ready";

  return (
    <div
      className="flex items-center gap-2.5 px-3 py-2 rounded border transition-all hover:border-blue-500/30 panel-in cursor-pointer"
      style={{
        background:   isActive   ? "rgba(40,60,100,0.4)"
                    : hasAssignment ? "rgba(22,28,52,0.6)"
                    : "rgba(20,25,45,0.5)",
        borderColor:  isSpeaking ? "rgba(20,200,240,0.35)"
                    : isActive   ? "rgba(80,140,255,0.4)"
                    : isReady    ? `${w.color}3a`
                    : hasAssignment ? `${w.color}25`
                    : "rgba(60,70,100,0.3)",
        animationDelay: `${index * 60}ms`,
        boxShadow:    isSpeaking  ? "0 0 12px rgba(20,180,210,0.18)"
                    : isActive    ? "0 0 12px rgba(80,200,120,0.12)"
                    : isReady     ? `0 0 10px ${w.color}12`
                    : "none",
        transition:   "border-color 0.3s ease, box-shadow 0.3s ease",
      }}
      onClick={() => onSelect?.(w)}
    >
      <div
        className="w-2 h-2 rounded-full shrink-0 led-pulse"
        style={{ backgroundColor: isSpeaking ? "#22d3ee" : w.color, color: isSpeaking ? "#22d3ee" : w.color }}
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <div className="text-xs font-mono font-medium truncate" style={{ color: "rgba(200,220,255,0.9)" }}>
            {w.name}
          </div>
          <span className="text-[6px] font-mono font-bold px-0.5 rounded shrink-0"
            style={{ color: `${w.color}99`, background: `${w.color}12`, border: `1px solid ${w.color}25` }}>
            {w.charter.callSign}
          </span>
          {(() => {
            const policy = getWorkerBrainPolicy(w.id);
            if (!policy) return null;
            const meta = brainTierMeta(policy.preferredTier);
            return (
              <span className="text-[5.5px] font-mono font-bold px-0.5 rounded shrink-0"
                style={{ color: meta.color, background: meta.bg, border: `1px solid ${meta.border}` }}>
                {meta.abbrev}
              </span>
            );
          })()}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[9px] truncate" style={{ color: "rgba(100,130,190,0.7)" }}>{w.charter.identityName}</span>
          {isReady && (
            <span className="text-[7px] font-mono px-1 rounded shrink-0"
              style={{ background: "rgba(74,222,128,0.1)", border: "1px solid rgba(74,222,128,0.3)", color: "rgba(74,222,128,0.8)" }}>
              READY
            </span>
          )}
          {!isReady && hasAssignment && (
            <span className="text-[7px] font-mono px-1 rounded shrink-0"
              style={{ background: `${w.color}14`, border: `1px solid ${w.color}30`, color: `${w.color}99` }}>
              TASK
            </span>
          )}
        </div>
      </div>
      <div
        className="text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded"
        style={{ color: statusColor, background: statusBg, border: statusBorder, transition: "all 0.3s ease" }}
      >
        {statusLabel}
      </div>
    </div>
  );
}

// ── Worker Readiness Diagnostic ──────────────────────────────────

interface ReadinessDiagnostic {
  score:           number;
  tier:            string;
  tierColor:       string;
  tierBg:          string;
  completedChecks: string[];
  blockedChecks:   Array<{ label: string; locked: boolean }>;
  nextSteps:       string[];
}

function buildWorkerReadinessDiagnostic(
  worker: Worker,
  ctx: {
    hasAssignment:         boolean;
    hasApprovedAssignment: boolean;
    isPipelineLinked:      boolean;
    hasDryRunPreview:      boolean;
    hasReviewedDryRun:     boolean;
    savedReviewCount:      number;
  },
): ReadinessDiagnostic {
  const done: string[]                               = [];
  const blocked: Array<{ label: string; locked: boolean }> = [];
  let score = 0;

  // ── Profile (0–30) ──
  if (worker.name && worker.role && worker.division) {
    done.push("Registry profile complete");  score += 5;
  } else blocked.push({ label: "Registry profile incomplete",    locked: false });

  if (worker.skills.length >= 3) {
    done.push(`Skills defined (${worker.skills.length})`);       score += 5;
  } else blocked.push({ label: `Skills insufficient (${worker.skills.length})`, locked: false });

  if (worker.outputs.length >= 1) {
    done.push(`Outputs defined (${worker.outputs.length})`);     score += 5;
  } else blocked.push({ label: "No outputs defined",            locked: false });

  if (worker.restrictions.length >= 1) {
    done.push("Safety restrictions defined");                    score += 5;
  } else blocked.push({ label: "No restrictions defined",       locked: false });

  if (worker.charter.identityName && worker.charter.primaryDuty.length > 10) {
    done.push("Brain + charter configured");                     score += 5;
  } else blocked.push({ label: "Brain + charter not configured", locked: false });

  if (WORKER_BRAIN_POLICIES.some(p => p.workerId === worker.id)) {
    done.push("Brain routing policy assigned");                  score += 5;
  } else blocked.push({ label: "Brain routing policy not assigned", locked: false });

  if (worker.readiness >= 50) {
    done.push(`Profile readiness ${worker.readiness}%`);        score += 5;
  } else blocked.push({ label: `Profile readiness below 50% (${worker.readiness}%)`, locked: false });

  // ── Assignment (0–21) ──
  if (ctx.hasAssignment) {
    done.push("Assigned to at least one mission");               score += 7;
  } else blocked.push({ label: "No mission assignment yet",     locked: false });

  if (ctx.hasApprovedAssignment) {
    done.push("Has approved assignment");                        score += 7;
  } else blocked.push({ label: "No approved assignment",        locked: false });

  if (ctx.isPipelineLinked) {
    done.push("Linked to pipeline mission");                     score += 7;
  } else blocked.push({ label: "Not linked to a pipeline mission", locked: false });

  // ── Dry-run (0–24) ──
  if (ctx.hasDryRunPreview) {
    done.push("Dry-run preview generated");                      score += 8;
  } else blocked.push({ label: "No dry-run preview generated",  locked: false });

  if (ctx.hasReviewedDryRun) {
    done.push("Dry-run output reviewed");                        score += 8;
  } else blocked.push({ label: "Dry-run output not reviewed",   locked: false });

  if (ctx.savedReviewCount > 0) {
    done.push(`Review saved to history (${ctx.savedReviewCount})`); score += 8;
  } else blocked.push({ label: "No review saved to history",    locked: false });

  // ── Execution (always LOCKED) ──
  blocked.push({ label: "Worker runtime connected",    locked: true });
  blocked.push({ label: "Tool permissions configured", locked: true });
  blocked.push({ label: "Execution policy enabled",    locked: true });

  // ── Tier ──
  let tier: string; let tierColor: string; let tierBg: string;
  if (ctx.hasReviewedDryRun || ctx.savedReviewCount > 0) {
    if (score >= 68) {
      tier = "MAX READINESS"; tierColor = "rgba(74,222,128,0.95)"; tierBg = "rgba(74,222,128,0.1)";
    } else {
      tier = "REVIEWED";      tierColor = "rgba(74,222,128,0.8)";  tierBg = "rgba(74,222,128,0.08)";
    }
  } else if (ctx.hasDryRunPreview) {
    tier = "DRY-RUN READY";   tierColor = "rgba(34,211,238,0.8)";  tierBg = "rgba(34,211,238,0.08)";
  } else if (ctx.isPipelineLinked) {
    tier = "PIPELINE-LINKED"; tierColor = "rgba(96,165,250,0.8)";  tierBg = "rgba(96,165,250,0.1)";
  } else if (ctx.hasAssignment) {
    tier = "ASSIGNED";        tierColor = "rgba(251,191,36,0.8)";  tierBg = "rgba(251,191,36,0.08)";
  } else {
    tier = "REGISTERED";      tierColor = "rgba(160,130,220,0.7)"; tierBg = "rgba(160,130,220,0.08)";
  }

  // ── Next steps ──
  const nextSteps: string[] = [];
  if (!ctx.hasAssignment)
    nextSteps.push("Submit a mission — Atlas will assign this worker");
  else if (!ctx.hasApprovedAssignment)
    nextSteps.push("Approve this worker's assignment in the Mission Queue");
  if (ctx.hasApprovedAssignment && !ctx.isPipelineLinked)
    nextSteps.push("Send the approved mission to pipeline via → PIPELINE");
  if (ctx.isPipelineLinked && !ctx.hasDryRunPreview)
    nextSteps.push("Generate a dry-run preview in the Worker Dry-Run Preview panel");
  if (ctx.hasDryRunPreview && !ctx.hasReviewedDryRun)
    nextSteps.push("Mark the dry-run as Reviewed or Needs Revision");
  if (ctx.hasReviewedDryRun && ctx.savedReviewCount === 0)
    nextSteps.push("Save the reviewed draft to local history");
  nextSteps.push("Execution readiness: blocked — worker runtime not connected");

  return { score, tier, tierColor, tierBg, completedChecks: done, blockedChecks: blocked, nextSteps };
}

function WorkerBrainSection({ worker }: { worker: Worker }) {
  const [open, setOpen] = useState(false);
  const policy = getWorkerBrainPolicy(worker.id);
  if (!policy) return null;
  const preferred = brainTierMeta(policy.preferredTier);
  const fallback  = brainTierMeta(policy.fallbackTier);

  return (
    <div className="rounded overflow-hidden"
      style={{ border: "1px solid rgba(100,120,200,0.18)" }}>
      <button
        className="w-full flex items-center gap-2 px-2.5 py-2 text-left"
        style={{ background: "rgba(14,18,40,0.8)" }}
        onClick={() => setOpen(v => !v)}
      >
        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: "rgba(167,139,250,0.6)" }} />
        <span className="text-[8px] font-mono font-bold tracking-wider flex-1"
          style={{ color: "rgba(167,139,250,0.8)" }}>
          Brain Routing Policy
        </span>
        <span className="text-[5.5px] font-mono font-bold px-1 py-0.5 rounded shrink-0"
          style={{ color: preferred.color, background: preferred.bg, border: `1px solid ${preferred.border}` }}>
          {preferred.abbrev}
        </span>
        <ChevronRight
          className="w-3 h-3 shrink-0 transition-transform duration-200"
          style={{ color: "rgba(100,120,180,0.4)", transform: open ? "rotate(90deg)" : "rotate(0deg)" }}
        />
      </button>
      {open && (
        <div className="px-2.5 pb-2.5 pt-1.5 space-y-2"
          style={{ background: "rgba(10,14,32,0.7)", borderTop: "1px solid rgba(100,120,200,0.12)" }}>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Preferred Tier</div>
              <div className="text-[8px] font-mono font-bold" style={{ color: preferred.color }}>{preferred.label}</div>
              <div className="text-[6.5px] font-mono" style={{ color: "rgba(100,130,180,0.5)" }}>{preferred.costSignal}</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Fallback Tier</div>
              <div className="text-[8px] font-mono font-bold" style={{ color: fallback.color }}>{fallback.label}</div>
              <div className="text-[6.5px] font-mono" style={{ color: "rgba(100,130,180,0.5)" }}>{fallback.costSignal}</div>
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Policy</div>
            <div className="text-[7.5px] font-mono leading-relaxed" style={{ color: "rgba(140,170,230,0.65)" }}>{policy.brainUsePolicy}</div>
          </div>
          {policy.localEligibleTasks.length > 0 && (
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Local / Free Tasks</div>
              {policy.localEligibleTasks.map((t, i) => (
                <div key={i} className="text-[7px] font-mono" style={{ color: "rgba(74,222,128,0.5)" }}>· {t}</div>
              ))}
            </div>
          )}
          {policy.advancedRequiredFor.length > 0 && (
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Advanced Required For</div>
              {policy.advancedRequiredFor.map((t, i) => (
                <div key={i} className="text-[7px] font-mono" style={{ color: "rgba(167,139,250,0.55)" }}>· {t}</div>
              ))}
            </div>
          )}
          {policy.humanOnlyFor.length > 0 && (
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Human-Only Gate</div>
              {policy.humanOnlyFor.map((t, i) => (
                <div key={i} className="flex items-start gap-1 text-[7px]" style={{ color: "rgba(248,113,113,0.55)" }}>
                  <span className="shrink-0">⊘</span><span>{t}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WorkerCharterSection({ worker }: { worker: Worker }) {
  const [open, setOpen] = useState(false);
  const { charter }     = worker;
  return (
    <div className="rounded overflow-hidden"
      style={{ border: `1px solid ${worker.color}22` }}>
      <button
        className="w-full flex items-center gap-2 px-2.5 py-2 text-left"
        style={{ background: "rgba(14,18,40,0.8)" }}
        onClick={() => setOpen(v => !v)}
      >
        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: worker.color }} />
        <span className="text-[8px] font-mono font-bold tracking-wider flex-1"
          style={{ color: `${worker.color}cc` }}>
          Worker Brain + Charter
        </span>
        <span className="text-[7px] font-mono font-bold px-1 py-0.5 rounded shrink-0"
          style={{ color: `${worker.color}99`, background: `${worker.color}12`, border: `1px solid ${worker.color}25` }}>
          {charter.callSign}
        </span>
        <ChevronRight
          className="w-3 h-3 shrink-0 transition-transform duration-200"
          style={{ color: "rgba(100,120,180,0.4)", transform: open ? "rotate(90deg)" : "rotate(0deg)" }}
        />
      </button>
      {open && (
        <div className="px-2.5 pb-2.5 pt-1.5 space-y-2"
          style={{ background: "rgba(10,14,32,0.7)", borderTop: `1px solid ${worker.color}18` }}>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Identity</div>
              <div className="text-[9px] font-mono font-bold" style={{ color: `${worker.color}cc` }}>{charter.identityName}</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Call Sign</div>
              <div className="text-[9px] font-mono font-bold" style={{ color: `${worker.color}cc` }}>{charter.callSign}</div>
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Primary Duty</div>
            <div className="text-[8px] font-mono leading-relaxed" style={{ color: "rgba(160,190,240,0.7)" }}>{charter.primaryDuty}</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest" style={{ color: "rgba(70,90,140,0.5)" }}>Specialist Brain</div>
            <div className="text-[8px] font-mono leading-relaxed" style={{ color: "rgba(160,190,240,0.7)" }}>{charter.specialistBrain}</div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Decision Lens</div>
            {charter.decisionLens.map((l, i) => (
              <div key={i} className="text-[7px] font-mono" style={{ color: "rgba(120,160,220,0.6)" }}>· {l}</div>
            ))}
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Core Responsibilities</div>
            {charter.coreResponsibilities.map((r, i) => (
              <div key={i} className="text-[7px] font-mono" style={{ color: "rgba(120,160,220,0.6)" }}>· {r}</div>
            ))}
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Standard Outputs</div>
            <div className="flex flex-wrap gap-0.5">
              {charter.standardOutputs.map((o, i) => (
                <span key={i} className="text-[7px] font-mono px-1 py-0 rounded"
                  style={{ background: `${worker.color}10`, border: `1px solid ${worker.color}28`, color: `${worker.color}99` }}>
                  {o}
                </span>
              ))}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Hard Boundaries</div>
            {charter.hardBoundaries.map((b, i) => (
              <div key={i} className="flex items-start gap-1 text-[7px]" style={{ color: "rgba(248,113,113,0.5)" }}>
                <span className="shrink-0 text-[6px]">✗</span>
                <span>{b}</span>
              </div>
            ))}
          </div>
          <div className="space-y-0.5">
            <div className="text-[6px] uppercase tracking-widest mb-0.5" style={{ color: "rgba(70,90,140,0.5)" }}>Escalation Triggers</div>
            {charter.escalationTriggers.map((t, i) => (
              <div key={i} className="text-[7px] font-mono" style={{ color: "rgba(251,191,36,0.5)" }}>⚠ {t}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────

function WorkerDetailPanel({
  worker,
  onClose,
  onInspect,
  allAssignments,
  missions,
  pipelineMissions,
  reviewState,
  isLastPreviewedWorker,
  savedReviewCount,
}: {
  worker:                Worker;
  onClose:               () => void;
  onInspect?:            () => void;
  allAssignments:        Record<number, WorkerAssignment[]>;
  missions:              Mission[];
  pipelineMissions:      DbMission[] | null;
  reviewState:           DryRunReviewState;
  isLastPreviewedWorker: boolean;
  savedReviewCount:      number;
}) {
  const sColor = workerStatusColor(worker.currentStatus);

  const workerAsgn = Object.values(allAssignments)
    .flat()
    .filter(a => a.workerId === worker.id);

  const missionTitle = (id: number) =>
    missions.find(m => m.id === id)?.title ?? `Mission #${id}`;

  // Which of this worker's missions were sent to pipeline (by name match)
  const pipelineMissionNames = new Set((pipelineMissions ?? []).map(p => p.name));
  const pipelineLinkedAsgn = workerAsgn.filter(a =>
    pipelineMissionNames.has(missionTitle(a.missionId))
  );

  const approvedCount = workerAsgn.filter(a =>
    a.status === "READY_FOR_EXECUTION" || a.status === "APPROVED"
  ).length;
  const pendingCount  = workerAsgn.filter(a => a.status === "WAITING_APPROVAL").length;

  const dryRunColor = reviewState === "REVIEWED"
    ? "rgba(74,222,128,0.75)"
    : reviewState === "NEEDS_REVISION"
    ? "rgba(248,113,113,0.65)"
    : "rgba(251,191,36,0.65)";

  const dryRunLabel = reviewState === "REVIEWED"
    ? "REVIEWED — NOT EXECUTED"
    : reviewState === "NEEDS_REVISION"
    ? "NEEDS REVISION"
    : "NOT REVIEWED";

  const dryRunBorder = reviewState === "REVIEWED"
    ? "rgba(74,222,128,0.2)"
    : reviewState === "NEEDS_REVISION"
    ? "rgba(248,113,113,0.2)"
    : "rgba(251,191,36,0.15)";

  // One-fire activity feed event on first render
  const inspectedRef = useRef(false);
  useEffect(() => {
    if (!inspectedRef.current) {
      inspectedRef.current = true;
      onInspect?.();
    }
  }, [onInspect]);

  const hasDryRunPreview  = isLastPreviewedWorker || savedReviewCount > 0;
  const hasReviewedDryRun = (isLastPreviewedWorker && reviewState !== "NOT_REVIEWED") || savedReviewCount > 0;

  const diag = buildWorkerReadinessDiagnostic(worker, {
    hasAssignment:         workerAsgn.length > 0,
    hasApprovedAssignment: approvedCount > 0,
    isPipelineLinked:      pipelineLinkedAsgn.length > 0,
    hasDryRunPreview,
    hasReviewedDryRun,
    savedReviewCount,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.76)", backdropFilter: "blur(5px)" }}
      onClick={onClose}
    >
      <div
        className="relative w-[460px] max-h-[88vh] overflow-y-auto rounded-lg font-mono panel-in"
        style={{
          background: "rgba(7,11,28,0.99)",
          border:     `1px solid ${worker.color}44`,
          boxShadow:  `0 0 48px ${worker.color}15, 0 0 90px rgba(0,0,0,0.9)`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── Header bar ── */}
        <div className="sticky top-0 z-10 flex items-center gap-3 px-5 py-3"
          style={{
            background:   "rgba(7,11,28,0.97)",
            borderBottom: `1px solid ${worker.color}25`,
          }}>
          <div className="w-2.5 h-2.5 rounded-full led-pulse shrink-0" style={{ backgroundColor: worker.color }} />
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold tracking-wider uppercase leading-none"
              style={{ color: "rgba(220,235,255,0.95)" }}>
              {worker.name}
            </div>
            <div className="text-[8px] tracking-widest mt-0.5 uppercase"
              style={{ color: "rgba(100,130,190,0.55)" }}>
              {worker.division} · {worker.role} · {worker.autonomyLevel}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[7px] font-bold tracking-wider px-1.5 py-0.5 rounded"
              style={{
                background: "rgba(248,113,113,0.08)",
                border:     "1px solid rgba(248,113,113,0.22)",
                color:      "rgba(248,113,113,0.75)",
              }}>
              EXEC: DISABLED
            </span>
            <button
              onClick={onClose}
              className="text-[9px] font-mono px-2 py-0.5 rounded transition-opacity hover:opacity-60"
              style={{ color: "rgba(100,130,180,0.6)", border: "1px solid rgba(60,80,130,0.35)" }}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-5">

          {/* ── Meta row ── */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Status",    value: worker.currentStatus,                           color: sColor },
              { label: "Approval",  value: worker.requiresApproval ? "REQUIRED" : "NONE", color: worker.requiresApproval ? "#fbbf24" : "#4ade80" },
              { label: "Readiness", value: `${worker.readiness}%`,                         color: worker.readiness >= 70 ? "#4ade80" : worker.readiness >= 45 ? "#60a5fa" : "#fbbf24" },
            ].map(({ label, value, color }) => (
              <div key={label} className="px-2 py-1.5 rounded"
                style={{ background: "rgba(16,22,48,0.8)", border: "1px solid rgba(50,65,110,0.3)" }}>
                <div className="text-[7px] uppercase tracking-widest mb-1"
                  style={{ color: "rgba(70,90,140,0.5)" }}>{label}</div>
                <div className="text-[10px] font-bold" style={{ color }}>{value}</div>
              </div>
            ))}
          </div>

          {/* ── Description ── */}
          <div>
            <div className="text-[7px] uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(70,90,140,0.55)" }}>Description</div>
            <p className="text-[9px] leading-relaxed"
              style={{ color: "rgba(155,185,235,0.75)" }}>
              {worker.description}
            </p>
          </div>

          {/* ── Execution Gate ── */}
          <div>
            <div className="text-[7px] uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(70,90,140,0.55)" }}>Execution Gate</div>
            <div className="rounded p-2.5 space-y-1.5"
              style={{ background: "rgba(248,113,113,0.05)", border: "1px solid rgba(248,113,113,0.18)" }}>
              <div className="flex items-center gap-2">
                <Shield className="w-3 h-3 shrink-0" style={{ color: "rgba(248,113,113,0.6)" }} />
                <span className="text-[9px] font-bold tracking-wider"
                  style={{ color: "rgba(248,113,113,0.85)" }}>
                  GATE LOCKED
                </span>
                <span className="ml-auto text-[7px] font-mono"
                  style={{ color: "rgba(248,113,113,0.4)" }}>
                  executionEnabled: false
                </span>
              </div>
              <div className="space-y-0.5 pl-5">
                {[
                  "executionEnabled: false on all 17 workers",
                  "No worker runtime connected",
                  "Execution policy not activated",
                ].map(r => (
                  <div key={r} className="flex items-center gap-1.5 text-[8px]"
                    style={{ color: "rgba(248,113,113,0.45)" }}>
                    <span className="shrink-0 text-[7px]">✗</span>
                    <span>{r}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Assignments ── */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="text-[7px] uppercase tracking-widest"
                style={{ color: "rgba(70,90,140,0.55)" }}>Assignments</div>
              {workerAsgn.length > 0 && (
                <div className="flex gap-1">
                  {approvedCount > 0 && (
                    <span className="text-[6px] font-mono px-1 rounded"
                      style={{ background: "rgba(74,222,128,0.08)", border: "1px solid rgba(74,222,128,0.2)", color: "rgba(74,222,128,0.65)" }}>
                      {approvedCount} READY
                    </span>
                  )}
                  {pendingCount > 0 && (
                    <span className="text-[6px] font-mono px-1 rounded"
                      style={{ background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.2)", color: "rgba(251,191,36,0.65)" }}>
                      {pendingCount} PENDING
                    </span>
                  )}
                </div>
              )}
            </div>
            {workerAsgn.length === 0 ? (
              <div className="text-[8px] py-1" style={{ color: "rgba(70,90,140,0.45)" }}>
                No assignments yet — dispatch a mission to queue this worker.
              </div>
            ) : (
              <div className="space-y-1">
                {workerAsgn.map(a => {
                  const sc = aStatusColor(a.status);
                  const isLinked = pipelineLinkedAsgn.some(p => p.id === a.id);
                  return (
                    <div key={a.id} className="flex items-start gap-2 px-2 py-1.5 rounded"
                      style={{
                        background: "rgba(14,20,45,0.7)",
                        border:     `1px solid ${sc}18`,
                      }}>
                      <div className="w-1 h-1 rounded-full shrink-0 mt-1.5" style={{ background: sc }} />
                      <div className="flex-1 min-w-0">
                        <div className="text-[8px] font-medium truncate"
                          style={{ color: "rgba(185,210,255,0.8)" }}>
                          {a.title}
                        </div>
                        <div className="text-[7px] mt-0.5"
                          style={{ color: "rgba(80,100,150,0.55)" }}>
                          {missionTitle(a.missionId)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {isLinked && (
                          <span className="text-[6px] font-mono px-1 rounded"
                            style={{ background: "rgba(100,160,255,0.08)", border: "1px solid rgba(100,160,255,0.22)", color: "rgba(100,160,255,0.6)" }}>
                            PIPELINE
                          </span>
                        )}
                        <span className="text-[7px] font-mono font-bold" style={{ color: sc }}>
                          {a.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── Pipeline missions ── */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="text-[7px] uppercase tracking-widest"
                style={{ color: "rgba(70,90,140,0.55)" }}>Local Pipeline</div>
              {(pipelineMissions ?? []).length > 0 && (
                <span className="text-[6px] font-mono px-1 rounded"
                  style={{ background: "rgba(100,160,255,0.07)", border: "1px solid rgba(100,160,255,0.2)", color: "rgba(100,160,255,0.55)" }}>
                  {(pipelineMissions ?? []).length} IN DB
                </span>
              )}
            </div>
            {!(pipelineMissions ?? []).length ? (
              <div className="text-[8px] py-1" style={{ color: "rgba(70,90,140,0.45)" }}>
                No pipeline missions — send a mission via → PIPELINE first.
              </div>
            ) : pipelineLinkedAsgn.length > 0 ? (
              <div className="space-y-1">
                {pipelineLinkedAsgn.map(a => {
                  const pm = (pipelineMissions ?? []).find(p => p.name === missionTitle(a.missionId));
                  if (!pm) return null;
                  return (
                    <div key={pm.id} className="flex items-center gap-2 px-2 py-1 rounded"
                      style={{ background: "rgba(14,20,45,0.7)", border: "1px solid rgba(100,160,255,0.15)" }}>
                      <div className="w-1 h-1 rounded-full shrink-0" style={{ background: "rgba(100,160,255,0.5)" }} />
                      <span className="text-[8px] flex-1 truncate"
                        style={{ color: "rgba(155,195,255,0.75)" }}>
                        {pm.name}
                      </span>
                      <span className="text-[6px] font-mono shrink-0"
                        style={{ color: "rgba(80,100,150,0.5)" }}>
                        {pm.status.toUpperCase()}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[8px] py-1" style={{ color: "rgba(70,90,140,0.45)" }}>
                {(pipelineMissions ?? []).length} mission{(pipelineMissions ?? []).length !== 1 ? "s" : ""} in pipeline — none linked to this worker&apos;s approved assignments.
              </div>
            )}
          </div>

          {/* ── Dry-run preview status ── */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <div className="text-[7px] uppercase tracking-widest"
                style={{ color: "rgba(70,90,140,0.55)" }}>Dry-Run Preview</div>
              {savedReviewCount > 0 && (
                <span className="text-[6px] font-mono px-1 rounded"
                  style={{
                    background: "rgba(96,165,250,0.07)",
                    border:     "1px solid rgba(96,165,250,0.18)",
                    color:      "rgba(147,197,253,0.6)",
                  }}>
                  {savedReviewCount} saved
                </span>
              )}
            </div>
            {isLastPreviewedWorker ? (
              <div className="flex items-center gap-2 px-2.5 py-2 rounded"
                style={{
                  background: `${dryRunBorder}22`,
                  border:     `1px solid ${dryRunBorder}`,
                }}>
                <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: dryRunColor }} />
                <div className="flex-1 min-w-0">
                  <div className="text-[9px] font-bold" style={{ color: dryRunColor }}>
                    {dryRunLabel}
                  </div>
                  <div className="text-[7px] mt-0.5" style={{ color: "rgba(80,100,150,0.55)" }}>
                    Last preview was for this worker · executionAllowed: false
                  </div>
                </div>
                <span className="text-[6px] font-mono shrink-0 px-1 py-0.5 rounded"
                  style={{
                    background: "rgba(248,113,113,0.07)",
                    border:     "1px solid rgba(248,113,113,0.18)",
                    color:      "rgba(248,113,113,0.5)",
                  }}>
                  DRAFT ONLY
                </span>
              </div>
            ) : (
              <div className="text-[8px] py-1" style={{ color: "rgba(70,90,140,0.45)" }}>
                {savedReviewCount > 0
                  ? `${savedReviewCount} review${savedReviewCount !== 1 ? "s" : ""} saved to history — see Review History panel.`
                  : "No dry-run preview generated for this worker yet."}
              </div>
            )}
          </div>

          {/* ── Worker Readiness Diagnostic ── */}
          <div className="rounded p-3 space-y-2.5"
            style={{
              background: "rgba(10,14,32,0.8)",
              border:     `1px solid ${diag.tierColor.replace("0.8", "0.2").replace("0.95", "0.2").replace("0.7", "0.18")}`,
            }}>

            {/* Header: score + tier */}
            <div className="flex items-center gap-2">
              <div className="text-[7px] uppercase tracking-widest"
                style={{ color: "rgba(70,90,140,0.55)" }}>
                Worker Readiness Diagnostic
              </div>
              <span className="ml-auto text-[7px] font-mono font-bold px-1.5 py-0.5 rounded"
                style={{ background: diag.tierBg, border: `1px solid ${diag.tierColor.replace("0.8","0.25").replace("0.95","0.3").replace("0.7","0.2")}`, color: diag.tierColor }}>
                {diag.tier}
              </span>
            </div>

            {/* Score bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[7px] font-mono" style={{ color: "rgba(80,100,150,0.6)" }}>
                  OPERATIONAL SCORE
                </span>
                <span className="text-[9px] font-mono font-bold" style={{ color: diag.tierColor }}>
                  {diag.score} <span style={{ color: "rgba(70,90,140,0.5)" }}>/ 75</span>
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden"
                style={{ background: "rgba(30,40,80,0.8)" }}>
                <div className="h-full rounded-full transition-all duration-700"
                  style={{
                    width:      `${(diag.score / 75) * 100}%`,
                    background: `linear-gradient(to right, ${diag.tierColor.replace("0.8","0.5").replace("0.95","0.6").replace("0.7","0.45")}, ${diag.tierColor})`,
                  }}
                />
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-[6px] font-mono px-1 py-0.5 rounded"
                  style={{
                    background: "rgba(248,113,113,0.07)",
                    border:     "1px solid rgba(248,113,113,0.18)",
                    color:      "rgba(248,113,113,0.5)",
                  }}>
                  EXECUTION READINESS: BLOCKED
                </span>
                <span className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.4)" }}>
                  max achievable without runtime: 75
                </span>
              </div>
            </div>

            {/* Completed checks */}
            {diag.completedChecks.length > 0 && (
              <div className="space-y-0.5">
                <div className="text-[6px] uppercase tracking-widest mb-1"
                  style={{ color: "rgba(70,90,140,0.45)" }}>
                  Completed ({diag.completedChecks.length})
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                  {diag.completedChecks.map(c => (
                    <div key={c} className="flex items-center gap-1 text-[7px]"
                      style={{ color: "rgba(74,222,128,0.65)" }}>
                      <span className="shrink-0 text-[6px]">✓</span>
                      <span className="truncate">{c}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Blocked / locked checks */}
            {diag.blockedChecks.length > 0 && (
              <div className="space-y-0.5">
                <div className="text-[6px] uppercase tracking-widest mb-1"
                  style={{ color: "rgba(70,90,140,0.45)" }}>
                  Blocked / Locked ({diag.blockedChecks.length})
                </div>
                <div className="space-y-0.5">
                  {diag.blockedChecks.map(c => (
                    <div key={c.label} className="flex items-center gap-1.5 text-[7px]">
                      <span className="shrink-0 text-[6px]"
                        style={{ color: c.locked ? "rgba(248,113,113,0.5)" : "rgba(100,130,180,0.45)" }}>
                        {c.locked ? "⊘" : "–"}
                      </span>
                      <span style={{ color: c.locked ? "rgba(248,113,113,0.5)" : "rgba(100,130,180,0.45)" }}>
                        {c.label}
                      </span>
                      {c.locked && (
                        <span className="ml-auto text-[5px] font-mono font-bold shrink-0"
                          style={{ color: "rgba(248,113,113,0.35)" }}>
                          LOCKED
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Next steps */}
            <div className="space-y-0.5">
              <div className="text-[6px] uppercase tracking-widest mb-1"
                style={{ color: "rgba(70,90,140,0.45)" }}>
                What would raise readiness
              </div>
              {diag.nextSteps.map((s, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[7px]"
                  style={{
                    color: s.startsWith("Execution") ? "rgba(248,113,113,0.45)" : "rgba(120,155,200,0.6)",
                  }}>
                  <span className="shrink-0 mt-px text-[6px]">
                    {s.startsWith("Execution") ? "⊘" : "→"}
                  </span>
                  <span>{s}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Skills ── */}
          <div>
            <div className="text-[7px] uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(70,90,140,0.55)" }}>Skills</div>
            <div className="flex flex-wrap gap-1">
              {worker.skills.map((s) => (
                <span key={s} className="text-[8px] px-1.5 py-0.5 rounded"
                  style={{ background: `${worker.color}10`, border: `1px solid ${worker.color}30`, color: `${worker.color}bb` }}>
                  {s}
                </span>
              ))}
            </div>
          </div>

          {/* ── Outputs ── */}
          <div>
            <div className="text-[7px] uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(70,90,140,0.55)" }}>Outputs</div>
            <div className="flex flex-wrap gap-1">
              {worker.outputs.map((o) => (
                <span key={o} className="text-[8px] px-1.5 py-0.5 rounded"
                  style={{ background: "rgba(96,165,250,0.06)", border: "1px solid rgba(96,165,250,0.16)", color: "rgba(147,197,253,0.65)" }}>
                  {o}
                </span>
              ))}
            </div>
          </div>

          {/* ── Restrictions ── */}
          <div>
            <div className="text-[7px] uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(70,90,140,0.55)" }}>Restrictions</div>
            <div className="space-y-1">
              {worker.restrictions.map((r) => (
                <div key={r} className="flex items-start gap-1.5 text-[8px]"
                  style={{ color: "rgba(248,113,113,0.55)" }}>
                  <span className="shrink-0 text-[7px] mt-px">✗</span>
                  <span>{r}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Worker Brain + Charter ── */}
          <WorkerCharterSection worker={worker} />

          {/* ── Brain Routing Policy ── */}
          <WorkerBrainSection worker={worker} />

          {/* ── Disabled execution button ── */}
          <button
            disabled
            className="w-full flex items-center justify-center gap-2 py-2 rounded text-[9px] font-bold tracking-wider cursor-not-allowed"
            style={{
              background: "rgba(248,113,113,0.04)",
              border:     "1px solid rgba(248,113,113,0.15)",
              color:      "rgba(248,113,113,0.28)",
            }}
          >
            <Shield className="w-3 h-3" />
            ⊘ EXECUTION LOCKED — RUNTIME NOT CONNECTED
          </button>

        </div>
      </div>
    </div>
  );
}

function aStatusColor(status: AssignmentStatus): string {
  if (status === "READY_FOR_EXECUTION" || status === "APPROVED") return "#4ade80";
  if (status === "WAITING_APPROVAL")  return "#fbbf24";
  if (status === "REJECTED")          return "rgba(248,113,113,0.45)";
  return "rgba(100,130,180,0.5)";
}

function MissionCard({
  m, index, assignments, onApprove, onReject, onApproveAll, demoMode, inPipeline, onSendToPipeline,
}: {
  m:                  Mission;
  index:              number;
  assignments?:       WorkerAssignment[];
  onApprove?:         (a: WorkerAssignment) => void;
  onReject?:          (a: WorkerAssignment) => void;
  onApproveAll?:      (missionId: number) => void;
  demoMode?:          boolean;
  inPipeline?:        boolean;
  onSendToPipeline?:  (m: Mission) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const statusColor = m.status === "READY_FOR_REVIEW" ? "#22d3ee"
    : m.status === "BLOCKED"   ? "#f87171"
    : m.status === "SIMULATED" ? "#fbbf24"
    : "#60a5fa";

  const priorityColor = m.priority === "URGENT" ? "#f87171"
    : m.priority === "HIGH"   ? "#fbbf24"
    : m.priority === "MEDIUM" ? "#60a5fa"
    : "#4ade80";

  const pendingCount = (assignments ?? []).filter(a => a.status === "WAITING_APPROVAL").length;
  const readyCount   = (assignments ?? []).filter(a => a.status === "READY_FOR_EXECUTION").length;
  const totalCount   = (assignments ?? []).length;

  return (
    <div
      className="px-3 py-2 rounded panel-in cursor-pointer transition-all"
      style={{
        background:     "rgba(18,25,50,0.7)",
        border:         `1px solid ${statusColor}22`,
        animationDelay: `${index * 80}ms`,
      }}
      onClick={() => setExpanded((v) => !v)}
    >
      {/* Card header */}
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-mono font-medium truncate mr-1"
          style={{ color: "rgba(190,215,255,0.85)", maxWidth: "120px" }}>
          {m.title}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {totalCount > 0 && (
            <span className="text-[7px] font-mono px-1 rounded"
              style={{
                background: pendingCount > 0 ? "rgba(251,191,36,0.1)" : "rgba(74,222,128,0.08)",
                border:     pendingCount > 0 ? "1px solid rgba(251,191,36,0.25)" : "1px solid rgba(74,222,128,0.2)",
                color:      pendingCount > 0 ? "rgba(251,191,36,0.75)" : "rgba(74,222,128,0.6)",
              }}>
              {pendingCount > 0 ? `${pendingCount}⏳` : `${readyCount}✓`}
            </span>
          )}
          <span className="text-[9px] font-mono font-bold" style={{ color: priorityColor }}>{m.priority}</span>
        </div>
      </div>

      {/* Status row */}
      <div className="flex items-center gap-1.5">
        <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: statusColor }} />
        <span className="text-[9px] font-mono tracking-wider" style={{ color: "rgba(100,130,180,0.6)" }}>
          {m.stage}
        </span>
        <span className="ml-auto text-[9px] font-mono font-bold tracking-wider" style={{ color: statusColor }}>
          {m.status.replace("_", " ")}
        </span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div className="mt-1.5 pt-1.5" style={{ borderTop: "1px solid rgba(60,80,130,0.3)" }}>
          <span className="text-[9px] font-mono" style={{ color: "rgba(120,150,200,0.65)", fontStyle: "italic" }}>
            "{m.sourceCommand.length > 56 ? m.sourceCommand.slice(0, 56) + "…" : m.sourceCommand}"
          </span>
          <div className="mt-1 text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
            {m.createdAt}
          </div>

          {/* → PIPELINE button — shown when at least one assignment is READY_FOR_EXECUTION */}
          {readyCount > 0 && !demoMode && (
            <div className="mt-2 flex items-center justify-end">
              {inPipeline ? (
                <span className="text-[8px] font-mono font-bold px-2 py-0.5 rounded"
                  style={{
                    background: "rgba(74,222,128,0.08)",
                    border:     "1px solid rgba(74,222,128,0.2)",
                    color:      "rgba(74,222,128,0.6)",
                  }}>
                  ✓ IN PIPELINE
                </span>
              ) : (
                <button
                  onClick={(e) => { e.stopPropagation(); onSendToPipeline?.(m); }}
                  className="text-[8px] font-mono font-bold px-2 py-0.5 rounded transition-opacity hover:opacity-80"
                  style={{
                    background: "rgba(100,160,255,0.1)",
                    border:     "1px solid rgba(100,160,255,0.3)",
                    color:      "rgba(140,185,255,0.85)",
                  }}
                >
                  → PIPELINE
                </button>
              )}
            </div>
          )}

          {/* Assignment workflow section */}
          {totalCount > 0 && (
            <div className="mt-2">
              {/* Section header with optional APPROVE ALL */}
              <div className="flex items-center gap-1 mb-1.5">
                <div className="flex-1 h-px" style={{ background: "rgba(60,80,130,0.3)" }} />
                <span className="text-[7px] font-mono tracking-widest uppercase shrink-0"
                  style={{ color: "rgba(70,90,140,0.5)" }}>
                  Assignments ({totalCount})
                </span>
                {pendingCount > 0 && !demoMode && (
                  <button
                    onClick={(e) => { e.stopPropagation(); onApproveAll?.(m.id); }}
                    className="text-[7px] font-mono px-1.5 py-0 rounded shrink-0 transition-opacity hover:opacity-80"
                    style={{
                      background: "rgba(74,222,128,0.08)",
                      border:     "1px solid rgba(74,222,128,0.28)",
                      color:      "rgba(74,222,128,0.75)",
                    }}
                  >
                    ✓ ALL
                  </button>
                )}
                <div className="flex-1 h-px" style={{ background: "rgba(60,80,130,0.3)" }} />
              </div>

              {/* Assignment rows */}
              <div className="space-y-2">
                {(assignments ?? []).map((a) => {
                  const worker     = WORKER_REGISTRY.find(w => w.id === a.workerId);
                  if (!worker) return null;
                  const isRejected = a.status === "REJECTED";
                  const isReady    = a.status === "READY_FOR_EXECUTION" || a.status === "APPROVED";
                  const isPending  = a.status === "WAITING_APPROVAL";
                  const sc         = aStatusColor(a.status);

                  return (
                    <div key={a.id}
                      className="flex items-start gap-1.5 rounded px-1.5 py-1 transition-all"
                      style={{
                        background: isReady  ? "rgba(40,80,50,0.15)"
                                  : isPending ? "rgba(50,40,15,0.2)"
                                  : isRejected ? "rgba(50,20,20,0.2)"
                                  : "transparent",
                        border:     isReady  ? "1px solid rgba(74,222,128,0.12)"
                                  : isPending ? "1px solid rgba(251,191,36,0.1)"
                                  : isRejected ? "1px solid rgba(248,113,113,0.1)"
                                  : "1px solid transparent",
                        opacity:    isRejected ? 0.5 : 1,
                      }}
                    >
                      {/* Worker LED */}
                      <div className="w-1.5 h-1.5 rounded-full shrink-0 mt-1"
                        style={{ background: isRejected ? "rgba(100,100,120,0.5)" : worker.color }} />

                      {/* Worker info + task title */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[9px] font-mono font-medium"
                            style={{ color: isRejected ? "rgba(120,140,170,0.5)" : "rgba(185,210,255,0.85)" }}>
                            {worker.name}
                          </span>
                          <span className="text-[7px]" style={{ color: "rgba(70,90,140,0.45)" }}>
                            {worker.division}
                          </span>
                        </div>
                        <span className="text-[8px] font-mono italic block truncate"
                          style={{ color: "rgba(100,130,190,0.45)" }}>
                          {a.title}
                        </span>
                      </div>

                      {/* Status + action buttons */}
                      <div className="flex flex-col items-end gap-0.5 shrink-0 ml-1">
                        <span className="text-[7px] font-mono font-bold tracking-wider" style={{ color: sc }}>
                          {isReady    ? "READY"
                           : isPending ? "PENDING"
                           : isRejected ? "REJECTED"
                           : a.status.replace("_", " ")}
                        </span>
                        <span className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.38)" }}>
                          EXEC DISABLED
                        </span>
                        {/* Approve / reject buttons — only for pending, not in demo */}
                        {isPending && !demoMode && (
                          <div className="flex gap-0.5 mt-0.5">
                            <button
                              onClick={(e) => { e.stopPropagation(); onApprove?.(a); }}
                              className="text-[7px] font-mono px-1.5 py-0 rounded transition-opacity hover:opacity-80"
                              style={{
                                background: "rgba(74,222,128,0.1)",
                                border:     "1px solid rgba(74,222,128,0.3)",
                                color:      "#4ade80",
                              }}
                            >
                              ✓
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onReject?.(a); }}
                              className="text-[7px] font-mono px-1.5 py-0 rounded transition-opacity hover:opacity-80"
                              style={{
                                background: "rgba(248,113,113,0.08)",
                                border:     "1px solid rgba(248,113,113,0.25)",
                                color:      "#f87171",
                              }}
                            >
                              ✗
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PipelineDashboard({
  missions, loading, error, onRefresh,
}: {
  missions: DbMission[] | null;
  loading:  boolean;
  error:    string | null;
  onRefresh: () => void;
}) {
  const dbStatusColor = (s: string) =>
    s === "active"    ? "#22d3ee"
    : s === "completed" ? "#4ade80"
    : s === "paused"    ? "#fbbf24"
    : "rgba(120,140,180,0.5)";

  return (
    <>
      {/* Section header */}
      <div className="flex items-center gap-2 px-1">
        <Database className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          title="Approved missions saved to local DB — no execution"
          style={{ color: "rgba(120,155,210,0.7)" }}>
          Local Pipeline
        </span>
        {missions !== null && (
          <span className="text-[8px] font-mono px-1 py-0.5 rounded"
            style={{
              background: "rgba(14,18,40,0.5)",
              border:     "1px solid rgba(50,65,110,0.25)",
              color:      "rgba(80,100,160,0.6)",
            }}>
            {missions.length} DB
          </span>
        )}
        <button
          onClick={onRefresh}
          disabled={loading}
          className="ml-auto text-[10px] font-mono px-1.5 py-0 rounded transition-opacity hover:opacity-80 disabled:opacity-25"
          style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
          title="Refresh from local DB"
        >
          {loading ? "…" : "↺"}
        </button>
      </div>

      {/* Body */}
      {loading && missions === null ? (
        <div className="px-3 py-2 text-center">
          <span className="text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
            Reading local DB…
          </span>
        </div>
      ) : error ? (
        <div className="px-2.5 py-2 rounded"
          style={{ background: "rgba(50,20,20,0.4)", border: "1px solid rgba(248,113,113,0.15)" }}>
          <span className="text-[9px] font-mono" style={{ color: "rgba(248,113,113,0.6)" }}>
            DB error: {error}
          </span>
        </div>
      ) : !missions || missions.length === 0 ? (
        <div className="px-3 py-3 rounded text-center space-y-1"
          style={{ background: "rgba(14,18,40,0.5)", border: "1px dashed rgba(60,80,130,0.3)" }}>
          <div className="text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
            No missions in pipeline yet
          </div>
          <div className="text-[8px] font-mono" style={{ color: "rgba(60,80,120,0.4)" }}>
            Approve a mission above, then tap → PIPELINE
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {missions.map((m) => {
            const { stage, priority, asgCount, fromAtlas } = parsePipelineDesc(m.description);
            const sc = dbStatusColor(m.status);
            const pColor = priority === "URGENT" ? "#f87171"
              : priority === "HIGH"   ? "#fbbf24"
              : priority === "MEDIUM" ? "#60a5fa"
              : priority === "LOW"    ? "#4ade80"
              : null;
            const dateStr = m.created_at
              ? m.created_at.slice(0, 16).replace("T", " ")
              : "";
            return (
              <div key={m.id} className="px-2.5 py-2 rounded"
                style={{
                  background: "rgba(18,25,50,0.65)",
                  border:     `1px solid ${sc}1a`,
                }}>
                {/* Name row */}
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono font-medium truncate mr-1"
                    style={{ color: "rgba(190,215,255,0.85)", maxWidth: "130px" }}>
                    {m.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {fromAtlas && (
                      <span className="text-[6px] font-mono font-bold px-1 py-0 rounded"
                        style={{
                          background: "rgba(100,160,255,0.08)",
                          color:      "rgba(100,160,255,0.5)",
                          border:     "1px solid rgba(100,160,255,0.15)",
                        }}>
                        ATLAS
                      </span>
                    )}
                    <span className="text-[7px] font-mono font-bold px-1 py-0 rounded"
                      style={{
                        color:      sc,
                        background: `${sc}12`,
                        border:     `1px solid ${sc}30`,
                      }}>
                      {m.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                {/* Meta row */}
                <div className="flex items-center gap-2 flex-wrap">
                  {stage && (
                    <span className="text-[8px] font-mono" style={{ color: "rgba(100,130,180,0.55)" }}>
                      {stage}
                    </span>
                  )}
                  {priority && pColor && (
                    <span className="text-[8px] font-mono font-bold" style={{ color: pColor, opacity: 0.75 }}>
                      {priority}
                    </span>
                  )}
                  {asgCount !== null && (
                    <span className="text-[8px] font-mono" style={{ color: "rgba(74,222,128,0.45)" }}>
                      {asgCount}W approved
                    </span>
                  )}
                  <span className="ml-auto text-[7px] font-mono shrink-0"
                    style={{ color: "rgba(70,90,140,0.45)" }}>
                    {dateStr}
                  </span>
                </div>

                {/* Safety row */}
                <div className="mt-0.5">
                  <span className="text-[6px] font-mono"
                    style={{ color: "rgba(248,113,113,0.32)" }}>
                    EXEC DISABLED — DRAFT ONLY — AWAITING EXECUTION GATE
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="px-1">
        <span className="text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
          Local SQLite only — no execution triggered
        </span>
      </div>
    </>
  );
}

function ExecutionGatePanel({
  missionCount, onInspect, dryRunReviewed,
}: {
  missionCount:    number;
  onInspect:       () => void;
  dryRunReviewed?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const inspectedRef            = useRef(false);
  const gate                    = buildExecutionGate(missionCount, dryRunReviewed);

  const handleToggle = () => {
    if (!expanded && !inspectedRef.current) {
      inspectedRef.current = true;
      onInspect();
    }
    setExpanded(v => !v);
  };

  return (
    <div className="rounded"
      style={{
        background: "rgba(18,22,46,0.7)",
        border:     "1px solid rgba(248,113,113,0.15)",
      }}>

      {/* Header — clickable to expand */}
      <button
        onClick={handleToggle}
        className="w-full flex items-center gap-2 px-2.5 py-2 text-left"
      >
        <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: "rgba(248,113,113,0.5)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase flex-1"
          style={{ color: "rgba(248,113,113,0.6)" }}>
          Execution Gate
        </span>
        <span className="text-[7px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.08)",
            border:     "1px solid rgba(248,113,113,0.25)",
            color:      "rgba(248,113,113,0.7)",
          }}>
          LOCKED
        </span>
        <ChevronRight
          className="w-3 h-3 shrink-0 transition-transform duration-200"
          style={{
            color:     "rgba(100,120,180,0.4)",
            transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
          }}
        />
      </button>

      {/* Compact status + disabled gate button */}
      <div className="px-2.5 pb-2 flex items-center justify-between gap-2">
        <span className="text-[8px] font-mono" style={{ color: "rgba(100,130,180,0.5)" }}>
          {missionCount > 0
            ? `${missionCount} mission${missionCount !== 1 ? "s" : ""} in pipeline — gate closed`
            : "No missions in pipeline — gate closed"}
        </span>
        <button
          disabled
          className="text-[7px] font-mono px-1.5 py-0.5 rounded shrink-0 cursor-not-allowed opacity-40"
          style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.2)",
            color:      "rgba(248,113,113,0.8)",
          }}
          title="Execution requires a future approved execution runtime"
        >
          ⊘ GATE LOCKED
        </button>
      </div>

      {/* Expanded checklist */}
      {expanded && (
        <div className="px-2.5 pb-2.5" style={{ borderTop: "1px solid rgba(50,65,110,0.3)" }}>
          {/* Required checks */}
          <div className="flex items-center gap-2 mt-2 mb-1.5">
            <div className="flex-1 h-px" style={{ background: "rgba(60,80,130,0.3)" }} />
            <span className="text-[7px] font-mono tracking-widest uppercase shrink-0"
              style={{ color: "rgba(70,90,140,0.5)" }}>
              Required before execution
            </span>
            <div className="flex-1 h-px" style={{ background: "rgba(60,80,130,0.3)" }} />
          </div>

          <div className="space-y-1 mb-2.5">
            {gate.checks.map((check) => {
              const isLocked   = check.state === "LOCKED";
              const isReviewed = check.state === "REVIEWED";
              const markerColor = isReviewed ? "rgba(74,222,128,0.5)"
                : isLocked ? "rgba(248,113,113,0.45)"
                : "rgba(251,191,36,0.45)";
              const stateColor  = isReviewed ? "rgba(74,222,128,0.6)"
                : isLocked ? "rgba(248,113,113,0.5)"
                : "rgba(251,191,36,0.5)";
              return (
                <div key={check.label} className="flex items-center gap-2">
                  <span className="text-[8px] shrink-0" style={{ color: markerColor }}>
                    {isReviewed ? "✓" : "✗"}
                  </span>
                  <span className="text-[8px] font-mono flex-1"
                    style={{ color: "rgba(120,145,190,0.65)" }}>
                    {check.label}
                  </span>
                  <span className="text-[7px] font-mono font-bold shrink-0" style={{ color: stateColor }}>
                    {check.state}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Blocked reasons */}
          <div className="pt-1.5 mb-2" style={{ borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[7px] font-mono block mb-1"
              style={{ color: "rgba(70,90,140,0.5)" }}>
              BLOCKED BY
            </span>
            {gate.blockedReasons.map((r) => (
              <div key={r} className="flex items-start gap-1.5 mb-0.5">
                <span className="text-[7px] shrink-0"
                  style={{ color: "rgba(248,113,113,0.35)" }}>—</span>
                <span className="text-[7px] font-mono"
                  style={{ color: "rgba(100,120,170,0.55)" }}>{r}</span>
              </div>
            ))}
          </div>

          {/* Full-width disabled button */}
          <button
            disabled
            className="w-full text-[8px] font-mono font-bold py-1.5 rounded cursor-not-allowed"
            style={{
              background: "rgba(248,113,113,0.04)",
              border:     "1px solid rgba(248,113,113,0.15)",
              color:      "rgba(248,113,113,0.38)",
            }}
            title="Execution requires a future approved execution runtime"
          >
            ⊘ GATE LOCKED — EXECUTION REQUIRES APPROVED RUNTIME
          </button>
        </div>
      )}
    </div>
  );
}

// ── Dry-run preview contract ─────────────────────────────────────

interface DryRunContract {
  mode:                   "DRY_RUN_PREVIEW";
  executionAllowed:       false;
  toolsAllowed:           false;
  sideEffectsAllowed:     false;
  workerRuntimeConnected: false;
  humanReviewRequired:    true;
}

const DRY_RUN_CONTRACT: DryRunContract = {
  mode:                   "DRY_RUN_PREVIEW",
  executionAllowed:       false,
  toolsAllowed:           false,
  sideEffectsAllowed:     false,
  workerRuntimeConnected: false,
  humanReviewRequired:    true,
};

const REVIEW_META: Record<DryRunReviewState, { color: string; borderColor: string; label: string }> = {
  NOT_REVIEWED:   { color: "rgba(251,191,36,0.7)",   borderColor: "rgba(251,191,36,0.18)",  label: "NOT REVIEWED — HUMAN CHECK REQUIRED"     },
  REVIEWED:       { color: "rgba(74,222,128,0.7)",   borderColor: "rgba(74,222,128,0.22)",  label: "REVIEWED — STILL NOT EXECUTED"           },
  NEEDS_REVISION: { color: "rgba(248,113,113,0.65)", borderColor: "rgba(248,113,113,0.22)", label: "NEEDS REVISION — GENERATE A NEW DRAFT"   },
};

function WorkerDryRunPanel({
  missions,
  onFeedEntry,
  onReviewStateChange,
  onPreviewWorkerChange,
  onSaveSuccess,
  demoMode,
}: {
  missions:               DbMission[] | null;
  onFeedEntry:            (type: string, msg: string) => void;
  onReviewStateChange?:   (s: DryRunReviewState) => void;
  onPreviewWorkerChange?: (workerId: string | null) => void;
  onSaveSuccess?:         () => void;
  demoMode?:              boolean;
}) {
  const [missionId,      setMissionId]      = useState<string>("");
  const [workerId,       setWorkerId]       = useState<string>("atlas");
  const [output,         setOutput]         = useState<string | null>(null);
  const [loading,        setLoading]        = useState(false);
  const [error,          setError]          = useState<string | null>(null);
  const [previewTs,      setPreviewTs]      = useState<string | null>(null);
  const [simulated,      setSimulated]      = useState(false);
  const [provider,       setProvider]       = useState<string>("unknown");
  const [model,          setModel]          = useState<string>("unknown");
  const [reviewState,    setReviewState]    = useState<DryRunReviewState>("NOT_REVIEWED");
  const [reviewNote,     setReviewNote]     = useState<string>("");
  const [saving,             setSaving]             = useState(false);
  const [savedToHistory,     setSavedToHistory]     = useState(false);
  const [isStreamingPreview, setIsStreamingPreview] = useState(false);
  const streamAbortRef = useRef<AbortController | null>(null);

  const hasMissions      = missions && missions.length > 0;
  const selectedMission  = missions?.find(m => m.id === missionId) ?? null;
  const selectedWorker   = WORKER_REGISTRY.find(w => w.id === workerId) ?? WORKER_REGISTRY[0];

  const canGenerate = !loading && hasMissions && selectedMission !== null;

  const handleMarkReviewed = () => {
    setReviewState("REVIEWED");
    onReviewStateChange?.("REVIEWED");
    onFeedEntry("Agent", "Dry-run preview marked reviewed — no execution unlocked");
  };

  const handleNeedsRevision = () => {
    setReviewState("NEEDS_REVISION");
    onReviewStateChange?.("NEEDS_REVISION");
    onFeedEntry("System", "Dry-run preview marked needs revision");
  };

  const handleClearReview = () => {
    setReviewState("NOT_REVIEWED");
    setReviewNote("");
    onReviewStateChange?.("NOT_REVIEWED");
    onFeedEntry("System", "Dry-run review cleared");
  };

  const handleGenerate = async () => {
    if (!canGenerate || !selectedMission || !selectedWorker) return;

    streamAbortRef.current?.abort();

    setLoading(true);
    setIsStreamingPreview(false);
    setOutput(null);
    setError(null);
    setPreviewTs(null);
    setReviewState("NOT_REVIEWED");
    setReviewNote("");
    setSavedToHistory(false);
    onReviewStateChange?.("NOT_REVIEWED");
    onFeedEntry("System", `Dry-run streaming preview requested for ${selectedWorker.name}`);

    const abort = new AbortController();
    streamAbortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName: selectedMission.name,
          missionDesc: selectedMission.description.slice(0, 600),
          workerName:  selectedWorker.name,
          workerRole:  selectedWorker.role,
          brainPrompt: buildWorkerBrainPrompt(selectedWorker),
          stream:      true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      setIsStreamingPreview(true);
      const reader       = res.body.getReader();
      const decoder      = new TextDecoder();
      let   buffer       = "";
      let   accumulated  = "";
      let   currentEvent = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") {
                    accumulated = json.finalText;
                    setOutput(json.finalText);
                  }
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                  setPreviewTs(new Date().toLocaleTimeString());
                  onPreviewWorkerChange?.(workerId);
                  onFeedEntry("Agent", "Dry-run streaming preview completed — no execution performed");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      const msg = e instanceof Error ? e.message : "Unknown error";
      setError(msg);
      onFeedEntry("System", `Dry-run preview failed: ${msg}`);
    } finally {
      setIsStreamingPreview(false);
      setLoading(false);
      streamAbortRef.current = null;
    }
  };

  const handleClear = () => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setOutput(null);
    setError(null);
    setPreviewTs(null);
    setIsStreamingPreview(false);
    setReviewState("NOT_REVIEWED");
    setReviewNote("");
    setSavedToHistory(false);
    onReviewStateChange?.("NOT_REVIEWED");
    onPreviewWorkerChange?.(null);
  };

  const handleSaveReview = async () => {
    if (!output || !selectedMission || reviewState === "NOT_REVIEWED" || demoMode) return;
    setSaving(true);
    try {
      const res = await fetch("/api/atlas/dry-run-reviews", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionId:   selectedMission.id,
          missionName: selectedMission.name,
          workerId:    workerId,
          workerName:  selectedWorker.name,
          reviewState: reviewState,
          reviewNote:  reviewNote,
          draftText:   output,
          provider:    provider,
          model:       model,
          simulated:   simulated,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      setSavedToHistory(true);
      onSaveSuccess?.();
      onFeedEntry("Agent", "Dry-run review saved to local history — no execution performed");
    } catch (e) {
      onFeedEntry("System", `Save to history failed: ${e instanceof Error ? e.message : "Unknown error"}`);
    } finally {
      setSaving(false);
    }
  };

  const contractKeys = Object.keys(DRY_RUN_CONTRACT).filter(
    k => k !== "mode" && k !== "humanReviewRequired"
  ) as (keyof typeof DRY_RUN_CONTRACT)[];

  return (
    <div className="rounded space-y-1.5"
      style={{
        background: "rgba(16,20,44,0.7)",
        border:     "1px solid rgba(100,160,255,0.12)",
        padding:    "10px",
      }}>

      {/* Section header */}
      <div className="flex items-center gap-2">
        <Cpu className="w-3.5 h-3.5 shrink-0" style={{ color: "rgba(100,160,255,0.55)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(120,155,210,0.7)" }}>
          Worker Dry-Run Preview
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(100,160,255,0.07)",
            border:     "1px solid rgba(100,160,255,0.18)",
            color:      "rgba(100,160,255,0.55)",
          }}>
          NO EXECUTION
        </span>
      </div>

      {/* Contract badges */}
      <div className="flex flex-wrap gap-1">
        {contractKeys.map(k => (
          <span key={k} className="text-[6px] font-mono px-1 py-0 rounded"
            style={{
              background: "rgba(248,113,113,0.06)",
              border:     "1px solid rgba(248,113,113,0.15)",
              color:      "rgba(248,113,113,0.45)",
            }}>
            {k.replace(/([A-Z])/g, " $1").trim().toUpperCase()}: {String(DRY_RUN_CONTRACT[k]).toUpperCase()}
          </span>
        ))}
        <span className="text-[6px] font-mono px-1 py-0 rounded"
          style={{
            background: "rgba(74,222,128,0.06)",
            border:     "1px solid rgba(74,222,128,0.18)",
            color:      "rgba(74,222,128,0.45)",
          }}>
          HUMAN REVIEW: REQUIRED
        </span>
      </div>

      {/* Selectors */}
      {!hasMissions ? (
        <div className="text-[8px] font-mono py-1" style={{ color: "rgba(80,100,150,0.5)" }}>
          Send a mission to pipeline first to enable dry-run preview.
        </div>
      ) : (
        <>
          {/* Mission selector */}
          <div className="space-y-0.5">
            <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,160,0.55)" }}>MISSION</span>
            <select
              value={missionId}
              onChange={e => { setMissionId(e.target.value); handleClear(); }}
              className="w-full text-[9px] font-mono px-1.5 py-1 rounded outline-none"
              style={{
                background:  "rgba(10,14,38,0.8)",
                border:      "1px solid rgba(60,80,130,0.4)",
                color:       missionId ? "rgba(185,210,255,0.85)" : "rgba(80,100,150,0.5)",
                appearance:  "none",
              }}
            >
              <option value="" disabled style={{ color: "rgba(80,100,150,0.5)" }}>
                — select pipeline mission —
              </option>
              {(missions ?? []).map(m => (
                <option key={m.id} value={m.id}
                  style={{ background: "#0e1228", color: "rgba(185,210,255,0.85)" }}>
                  {m.name.length > 38 ? m.name.slice(0, 38) + "…" : m.name}
                </option>
              ))}
            </select>
          </div>

          {/* Worker selector */}
          <div className="space-y-0.5">
            <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,160,0.55)" }}>WORKER</span>
            <select
              value={workerId}
              onChange={e => { setWorkerId(e.target.value); handleClear(); }}
              className="w-full text-[9px] font-mono px-1.5 py-1 rounded outline-none"
              style={{
                background: "rgba(10,14,38,0.8)",
                border:     "1px solid rgba(60,80,130,0.4)",
                color:      "rgba(185,210,255,0.85)",
                appearance: "none",
              }}
            >
              {WORKER_REGISTRY.map(w => (
                <option key={w.id} value={w.id}
                  style={{ background: "#0e1228", color: "rgba(185,210,255,0.85)" }}>
                  {w.name} — {w.role}
                </option>
              ))}
            </select>
          </div>

          {/* Generate button */}
          <button
            onClick={handleGenerate}
            disabled={!canGenerate}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
            style={{
              background: "rgba(60,100,200,0.1)",
              border:     "1px solid rgba(80,130,255,0.25)",
              color:      "rgba(140,185,255,0.85)",
            }}
          >
            {loading ? (
              <>
                <Activity className="w-3 h-3 animate-pulse" />
                {isStreamingPreview ? "Streaming draft…" : "Connecting…"}
              </>
            ) : (
              <>
                <ChevronRight className="w-3 h-3" />
                Preview Worker Draft
              </>
            )}
          </button>

          {/* Output area */}
          {(output || error) && (
            <div className="rounded overflow-hidden"
              style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

              {/* Output header */}
              <div className="flex items-center gap-2 px-2 py-1"
                style={{ background: "rgba(14,18,40,0.8)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
                <span className="text-[8px] font-mono font-bold flex-1"
                  style={{ color: selectedWorker.color }}>
                  {selectedWorker.name}
                </span>
                {selectedMission && (
                  <span className="text-[7px] font-mono truncate max-w-[100px]"
                    style={{ color: "rgba(100,130,180,0.5)" }}>
                    {selectedMission.name}
                  </span>
                )}
                {previewTs && (
                  <span className="text-[7px] font-mono shrink-0"
                    style={{ color: "rgba(70,90,140,0.5)" }}>
                    {previewTs}
                  </span>
                )}
                <button
                  onClick={handleClear}
                  className="text-[7px] font-mono px-1 py-0 rounded opacity-40 hover:opacity-80 transition-opacity shrink-0"
                  style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
                >
                  CLR
                </button>
              </div>

              {/* Output body */}
              {error ? (
                <div className="px-2 py-2"
                  style={{ background: "rgba(50,20,20,0.4)" }}>
                  <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                    Error: {error}
                  </span>
                </div>
              ) : (
                <div className="px-2 py-2"
                  style={{ background: "rgba(12,16,36,0.6)" }}>
                  <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                    style={{ color: "rgba(175,205,255,0.8)" }}>
                    {output}{isStreamingPreview && loading ? <span style={{ color: "rgba(96,165,250,0.9)", animation: "pulse 1s ease-in-out infinite" }}>▌</span> : ""}
                  </pre>
                </div>
              )}

              {/* Safety footer */}
              <div className="flex items-center gap-2 px-2 py-1"
                style={{ background: "rgba(14,18,40,0.7)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
                <span className="text-[6px] font-mono font-bold"
                  style={{ color: "rgba(248,113,113,0.5)" }}>
                  DRAFT ONLY — NOT EXECUTED — HUMAN REVIEW REQUIRED
                </span>
                {simulated && (
                  <span className="ml-auto text-[6px] font-mono shrink-0"
                    style={{ color: "rgba(251,191,36,0.4)" }}>
                    SIMULATED
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Review panel — only shown when streaming is done and there is output */}
          {output && !error && !loading && (
            <div className="rounded p-2 space-y-1.5"
              style={{
                background:  "rgba(14,18,42,0.8)",
                border:      `1px solid ${REVIEW_META[reviewState].borderColor}`,
              }}>

              {/* Review state label + action buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[8px] font-mono font-bold"
                  style={{ color: REVIEW_META[reviewState].color }}>
                  {REVIEW_META[reviewState].label}
                </span>
                <div className="ml-auto flex gap-1 shrink-0">
                  {reviewState !== "REVIEWED" && (
                    <button
                      onClick={e => { e.stopPropagation(); handleMarkReviewed(); }}
                      className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-70"
                      style={{
                        background: "rgba(74,222,128,0.07)",
                        border:     "1px solid rgba(74,222,128,0.25)",
                        color:      "rgba(74,222,128,0.8)",
                      }}>
                      ✓ Mark Reviewed
                    </button>
                  )}
                  {reviewState !== "NEEDS_REVISION" && (
                    <button
                      onClick={e => { e.stopPropagation(); handleNeedsRevision(); }}
                      className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-70"
                      style={{
                        background: "rgba(251,191,36,0.07)",
                        border:     "1px solid rgba(251,191,36,0.25)",
                        color:      "rgba(251,191,36,0.8)",
                      }}>
                      ↻ Needs Revision
                    </button>
                  )}
                  {reviewState !== "NOT_REVIEWED" && (
                    <button
                      onClick={e => { e.stopPropagation(); handleClearReview(); }}
                      className="text-[7px] font-mono px-1 py-0.5 rounded transition-opacity hover:opacity-100 opacity-50"
                      style={{
                        color:  "rgba(140,185,255,0.7)",
                        border: "1px solid rgba(80,120,200,0.2)",
                      }}>
                      CLR
                    </button>
                  )}
                </div>
              </div>

              {/* Safety line */}
              <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.38)" }}>
                DRAFT ONLY — NOT EXECUTED — EXECUTION GATE LOCKED
              </div>

              {/* Review note textarea */}
              <div className="space-y-0.5">
                <span className="text-[7px] font-mono block"
                  style={{ color: "rgba(70,90,140,0.5)" }}>
                  REVIEW NOTE
                </span>
                <textarea
                  value={reviewNote}
                  onChange={e => setReviewNote(e.target.value)}
                  placeholder="Add a review note…"
                  rows={2}
                  className="w-full resize-none outline-none text-[8px] font-mono px-1.5 py-1 rounded placeholder:opacity-25"
                  style={{
                    color:       "rgba(160,190,240,0.8)",
                    background:  "rgba(8,11,30,0.7)",
                    border:      "1px solid rgba(50,65,110,0.3)",
                    caretColor:  "#60a5fa",
                  }}
                />
              </div>

              {/* Save to history — only when review state is set and not in demo mode */}
              {reviewState !== "NOT_REVIEWED" && (
                <div className="flex items-center gap-2 pt-0.5">
                  {demoMode ? (
                    <span className="text-[7px] font-mono" style={{ color: "rgba(70,90,140,0.45)" }}>
                      History saving disabled in demo mode
                    </span>
                  ) : savedToHistory ? (
                    <span className="text-[7px] font-mono font-bold"
                      style={{ color: "rgba(74,222,128,0.65)" }}>
                      ✓ Saved to local history
                    </span>
                  ) : (
                    <button
                      onClick={e => { e.stopPropagation(); handleSaveReview(); }}
                      disabled={saving}
                      className="flex items-center gap-1 text-[7px] font-mono px-2 py-0.5 rounded transition-opacity hover:opacity-90 disabled:opacity-40"
                      style={{
                        background: "rgba(96,165,250,0.08)",
                        border:     "1px solid rgba(96,165,250,0.25)",
                        color:      "rgba(147,197,253,0.8)",
                      }}>
                      <Download className="w-2.5 h-2.5" />
                      {saving ? "Saving…" : "Save Review to History"}
                    </button>
                  )}
                  <span className="ml-auto text-[6px] font-mono"
                    style={{ color: "rgba(70,90,140,0.4)" }}>
                    LOCAL SQLITE ONLY
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Multi-Worker Dry-Run Sequence Panel ─────────────────────────

function MultiWorkerDryRunPanel({
  missions, localMissions, assignments, onFeedEntry, demoMode,
}: {
  missions:       DbMission[] | null;
  localMissions:  Mission[];
  assignments:    Record<number, WorkerAssignment[]>;
  onFeedEntry:    (type: string, msg: string) => void;
  demoMode?:      boolean;
}) {
  const [sequenceMissionId, setSequenceMissionId] = useState<string>("");
  const [previews,          setPreviews]          = useState<SequencePreview[]>([]);
  const [running,           setRunning]           = useState(false);
  const [expanded,          setExpanded]          = useState<Set<number>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);

  const selectedDbMission = (missions ?? []).find(m => m.id === sequenceMissionId) ?? null;
  const localMission      = localMissions.find(m => m.title === selectedDbMission?.name) ?? null;
  const missionAsgn       = localMission ? (assignments[localMission.id] ?? []) : [];
  const approvedAsgn      = missionAsgn.filter(a => a.status === "READY_FOR_EXECUTION" || a.status === "APPROVED");
  const pendingAsgn       = missionAsgn.filter(a => a.status === "WAITING_APPROVAL" || a.status === "SUGGESTED");
  const hasApproved       = approvedAsgn.length > 0;
  const targetAsgn        = hasApproved ? approvedAsgn : pendingAsgn;

  const hasMissions    = !!(missions && missions.length > 0);
  const canStart       = !running && selectedDbMission !== null && targetAsgn.length > 0;
  const doneCount      = previews.filter(p => p.status === "DONE" || p.status === "FAILED").length;
  const cancelledCount = previews.filter(p => p.status === "CANCELLED").length;
  const totalCount     = previews.length;
  const hasPreviews    = totalCount > 0;

  const handleMissionChange = (id: string) => {
    if (running) return;
    setSequenceMissionId(id);
    setPreviews([]);
    setExpanded(new Set());
  };

  const handleClearSequence = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPreviews([]);
    setRunning(false);
    setExpanded(new Set());
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const toggleExpanded = (idx: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  };

  const setPreviewReview = (idx: number, state: DryRunReviewState) => {
    setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, reviewState: state } : p));
  };

  const handleStart = async () => {
    if (!canStart || !selectedDbMission) return;

    const workers = targetAsgn.map(a => ({
      assignment: a,
      worker:     WORKER_REGISTRY.find(w => w.id === a.workerId) ?? WORKER_REGISTRY[0],
    }));

    const initial: SequencePreview[] = workers.map(({ assignment, worker }) => ({
      assignment, worker,
      output: "", status: "PENDING", provider: "unknown", model: "unknown",
      simulated: false, reviewState: "NOT_REVIEWED",
    }));

    setPreviews(initial);
    setExpanded(new Set(workers.map((_, i) => i)));
    setRunning(true);
    onFeedEntry("System", `Multi-worker dry-run sequence started for "${selectedDbMission.name}"`);

    const abort = new AbortController();
    abortRef.current = abort;

    let failedCount = 0;
    let cancelled   = false;

    try {
      for (let idx = 0; idx < initial.length; idx++) {
        if (abort.signal.aborted) {
          setPreviews(prev => prev.map((p, i) => i >= idx ? { ...p, status: "CANCELLED" } : p));
          cancelled = true;
          break;
        }

        const { worker } = initial[idx];
        setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, status: "STREAMING" } : p));

        let workerDone     = false;
        let accumulated    = "";
        let currentEvent   = "";
        let finalProvider  = "unknown";
        let finalModel     = "unknown";
        let finalSimulated = false;

        try {
          const res = await fetch("/api/atlas/worker-preview", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({
              missionName: selectedDbMission.name,
              missionDesc: (selectedDbMission.description ?? "").slice(0, 600),
              workerName:  worker.name,
              workerRole:  worker.role,
              brainPrompt: buildWorkerBrainPrompt(worker),
              stream:      true,
            }),
            signal: abort.signal,
          });

          if (!res.ok || !res.body) {
            const err = await res.json().catch(() => ({})) as { error?: string };
            throw new Error(err.error ?? `HTTP ${res.status}`);
          }

          const reader  = res.body.getReader();
          const decoder = new TextDecoder();
          let   buffer  = "";

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (line.startsWith("event: ")) {
                  currentEvent = line.slice(7).trim();
                } else if (line.startsWith("data: ")) {
                  const data = line.slice(6).trim();
                  if (!data) continue;
                  try {
                    const json = JSON.parse(data) as Record<string, unknown>;
                    if (currentEvent === "meta") {
                      finalProvider  = String(json.provider ?? "unknown");
                      finalModel     = String(json.model ?? "unknown");
                      finalSimulated = json.simulated === true;
                      setPreviews(prev => prev.map((p, i) => i === idx
                        ? { ...p, provider: finalProvider, model: finalModel, simulated: finalSimulated }
                        : p
                      ));
                    } else if (currentEvent === "chunk") {
                      accumulated += String(json.text ?? "");
                      const acc = accumulated;
                      setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, output: acc } : p));
                    } else if (currentEvent === "done") {
                      if (typeof json.finalText === "string") accumulated = json.finalText;
                      const finalProv = String(json.provider ?? finalProvider);
                      const finalMod  = String(json.model ?? finalModel);
                      const finalSim  = json.simulated === true;
                      setPreviews(prev => prev.map((p, i) => i === idx
                        ? { ...p, output: accumulated, provider: finalProv, model: finalMod, simulated: finalSim, status: "DONE" }
                        : p
                      ));
                      workerDone = true;
                      onFeedEntry("Agent", `Dry-run preview generated for ${worker.name} — no execution performed`);
                    } else if (currentEvent === "error") {
                      throw new Error(String(json.message ?? "Stream error"));
                    }
                  } catch (e) {
                    if (currentEvent === "error") throw e;
                  }
                } else if (line === "") {
                  currentEvent = "";
                }
              }
            }
          } finally {
            reader.releaseLock();
          }

          if (!workerDone && !abort.signal.aborted) {
            setPreviews(prev => prev.map((p, i) => i === idx && p.status === "STREAMING"
              ? { ...p, status: "FAILED", error: "Incomplete stream" }
              : p
            ));
            failedCount++;
          }

        } catch (e) {
          if (e instanceof Error && e.name === "AbortError") {
            setPreviews(prev => prev.map((p, i) => i >= idx ? { ...p, status: "CANCELLED" } : p));
            cancelled = true;
            break;
          }
          const msg = e instanceof Error ? e.message : "Unknown error";
          setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, status: "FAILED", error: msg } : p));
          failedCount++;
        }
      }

      if (cancelled) {
        onFeedEntry("System", "Multi-worker dry-run sequence cancelled");
      } else if (failedCount > 0) {
        onFeedEntry("System", `Multi-worker dry-run sequence completed — ${failedCount} preview${failedCount !== 1 ? "s" : ""} failed — no execution performed`);
      } else {
        onFeedEntry("Agent", "Multi-worker dry-run sequence completed — no execution performed");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  const contractKeys = (Object.keys(DRY_RUN_CONTRACT) as (keyof typeof DRY_RUN_CONTRACT)[])
    .filter(k => k !== "mode" && k !== "humanReviewRequired");

  if (demoMode) return null;

  return (
    <div className="rounded space-y-1.5"
      style={{
        background: "rgba(16,20,44,0.7)",
        border:     "1px solid rgba(100,160,255,0.12)",
        padding:    "10px",
      }}>

      {/* Header */}
      <div className="flex items-center gap-2">
        <Network className="w-3.5 h-3.5 shrink-0" style={{ color: "rgba(100,160,255,0.55)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(120,155,210,0.7)" }}>
          Multi-Worker Dry-Run Sequence
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(100,160,255,0.07)",
            border:     "1px solid rgba(100,160,255,0.18)",
            color:      "rgba(100,160,255,0.55)",
          }}>
          NO EXECUTION
        </span>
      </div>

      {/* Contract badges */}
      <div className="flex flex-wrap gap-1">
        {contractKeys.map(k => (
          <span key={k} className="text-[6px] font-mono px-1 py-0 rounded"
            style={{
              background: "rgba(248,113,113,0.06)",
              border:     "1px solid rgba(248,113,113,0.15)",
              color:      "rgba(248,113,113,0.45)",
            }}>
            {(k as string).replace(/([A-Z])/g, " $1").trim().toUpperCase()}: {String(DRY_RUN_CONTRACT[k]).toUpperCase()}
          </span>
        ))}
        <span className="text-[6px] font-mono px-1 py-0 rounded"
          style={{
            background: "rgba(74,222,128,0.06)",
            border:     "1px solid rgba(74,222,128,0.18)",
            color:      "rgba(74,222,128,0.45)",
          }}>
          HUMAN REVIEW: REQUIRED
        </span>
      </div>

      {/* Mission selector */}
      {!hasMissions ? (
        <div className="text-[8px] font-mono py-1" style={{ color: "rgba(80,100,150,0.5)" }}>
          Send a mission to pipeline first to enable multi-worker dry-run.
        </div>
      ) : (
        <>
          <div className="space-y-0.5">
            <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,160,0.55)" }}>MISSION</span>
            <select
              value={sequenceMissionId}
              onChange={e => handleMissionChange(e.target.value)}
              disabled={running}
              className="w-full text-[9px] font-mono px-1.5 py-1 rounded outline-none disabled:opacity-40"
              style={{
                background:  "rgba(10,14,38,0.8)",
                border:      "1px solid rgba(60,80,130,0.4)",
                color:       sequenceMissionId ? "rgba(185,210,255,0.85)" : "rgba(80,100,150,0.5)",
                appearance:  "none",
              }}
            >
              <option value="" disabled style={{ color: "rgba(80,100,150,0.5)" }}>
                — select pipeline mission —
              </option>
              {(missions ?? []).map(m => (
                <option key={m.id} value={m.id}
                  style={{ background: "#0e1228", color: "rgba(185,210,255,0.85)" }}>
                  {m.name.length > 38 ? m.name.slice(0, 38) + "…" : m.name}
                </option>
              ))}
            </select>
          </div>

          {/* Worker queue */}
          {selectedDbMission && (
            <div className="rounded p-2 space-y-1"
              style={{ background: "rgba(10,14,36,0.6)", border: "1px solid rgba(50,65,110,0.3)" }}>
              {targetAsgn.length === 0 ? (
                <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
                  No assigned workers for this mission yet.
                </span>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[7px] font-mono font-bold"
                      style={{ color: hasApproved ? "rgba(74,222,128,0.7)" : "rgba(251,191,36,0.65)" }}>
                      {hasApproved
                        ? `${approvedAsgn.length} APPROVED WORKER${approvedAsgn.length !== 1 ? "S" : ""}`
                        : `${pendingAsgn.length} WORKER${pendingAsgn.length !== 1 ? "S" : ""} — AWAITING APPROVAL`}
                    </span>
                    {!hasApproved && (
                      <span className="text-[6px] font-mono px-1 rounded"
                        style={{
                          background: "rgba(251,191,36,0.07)",
                          border:     "1px solid rgba(251,191,36,0.2)",
                          color:      "rgba(251,191,36,0.5)",
                        }}>
                        ⚠ PENDING
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {targetAsgn.map(a => {
                      const w = WORKER_REGISTRY.find(w => w.id === a.workerId);
                      if (!w) return null;
                      return (
                        <span key={a.id} className="text-[7px] font-mono px-1.5 py-0 rounded"
                          style={{
                            background: "rgba(20,26,56,0.7)",
                            border:     `1px solid ${w.color}28`,
                            color:      w.color,
                          }}>
                          {w.name}
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={handleStart}
              disabled={!canStart}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
              style={{
                background: "rgba(60,100,200,0.1)",
                border:     "1px solid rgba(80,130,255,0.25)",
                color:      "rgba(140,185,255,0.85)",
              }}
            >
              {running ? (
                <>
                  <Activity className="w-3 h-3 animate-pulse" />
                  Sequence running…
                </>
              ) : (
                <>
                  <ChevronRight className="w-3 h-3" />
                  Preview Assigned Workers
                </>
              )}
            </button>
            {running && (
              <button
                onClick={handleCancel}
                className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.2)",
                  color:      "rgba(248,113,113,0.7)",
                }}
              >
                Cancel
              </button>
            )}
            {hasPreviews && !running && (
              <button
                onClick={handleClearSequence}
                className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
              >
                CLR
              </button>
            )}
          </div>

          {/* Progress */}
          {hasPreviews && (
            <div className="flex items-center gap-2 text-[7px] font-mono"
              style={{ color: "rgba(100,130,180,0.6)" }}>
              <span>
                {doneCount} of {totalCount} draft preview{totalCount !== 1 ? "s" : ""} generated
              </span>
              {cancelledCount > 0 && (
                <span style={{ color: "rgba(248,113,113,0.5)" }}>
                  · {cancelledCount} cancelled
                </span>
              )}
              <span className="ml-auto" style={{ color: "rgba(248,113,113,0.4)" }}>
                DRAFT ONLY — NO EXECUTION
              </span>
            </div>
          )}

          {/* Preview cards */}
          {previews.map((p, idx) => {
            const isExpanded  = expanded.has(idx);
            const isStreaming = p.status === "STREAMING";
            const statusColor = p.status === "DONE"
              ? "rgba(74,222,128,0.7)"
              : p.status === "STREAMING"
              ? "rgba(96,165,250,0.8)"
              : p.status === "FAILED"
              ? "rgba(248,113,113,0.7)"
              : p.status === "CANCELLED"
              ? "rgba(100,120,160,0.5)"
              : "rgba(100,120,160,0.4)";

            return (
              <div key={idx} className="rounded overflow-hidden"
                style={{ border: `1px solid rgba(60,80,130,0.35)` }}>

                {/* Card header */}
                <button
                  className="w-full flex items-center gap-2 px-2 py-1 text-left"
                  style={{ background: "rgba(14,18,40,0.8)" }}
                  onClick={() => toggleExpanded(idx)}
                >
                  <span className="text-[8px] font-mono font-bold shrink-0"
                    style={{ color: p.worker.color }}>
                    {p.worker.name}
                  </span>
                  <span className="text-[7px] font-mono truncate flex-1"
                    style={{ color: "rgba(100,130,180,0.5)" }}>
                    {selectedDbMission?.name}
                  </span>
                  <span className="text-[6px] font-mono px-1 py-0 rounded shrink-0"
                    style={{ color: statusColor, border: `1px solid ${statusColor}44` }}>
                    {p.status === "STREAMING" ? "STREAMING" : p.status}
                  </span>
                  {isStreaming && (
                    <Activity className="w-2.5 h-2.5 animate-pulse shrink-0" style={{ color: "rgba(96,165,250,0.7)" }} />
                  )}
                  <ChevronRight
                    className={`w-3 h-3 shrink-0 transition-transform ${isExpanded ? "rotate-90" : ""}`}
                    style={{ color: "rgba(80,110,170,0.5)" }}
                  />
                </button>

                {/* Card body */}
                {isExpanded && (
                  <>
                    <div className="px-2 py-2"
                      style={{ background: "rgba(12,16,36,0.6)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
                      {p.status === "FAILED" ? (
                        <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                          Error: {p.error ?? "Unknown error"}
                        </span>
                      ) : p.status === "CANCELLED" ? (
                        <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                          Cancelled before preview was generated.
                        </span>
                      ) : p.status === "PENDING" ? (
                        <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.4)" }}>
                          Queued — waiting for earlier workers to complete.
                        </span>
                      ) : (
                        <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                          style={{ color: "rgba(175,205,255,0.8)" }}>
                          {p.output}{isStreaming ? <span style={{ color: "rgba(96,165,250,0.9)" }}>▌</span> : ""}
                        </pre>
                      )}
                    </div>

                    {/* Card footer */}
                    <div className="flex items-center gap-2 px-2 py-1"
                      style={{ background: "rgba(14,18,40,0.7)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
                      <span className="text-[6px] font-mono font-bold"
                        style={{ color: "rgba(248,113,113,0.5)" }}>
                        DRAFT ONLY — NOT EXECUTED
                      </span>
                      {p.simulated && (
                        <span className="text-[6px] font-mono" style={{ color: "rgba(251,191,36,0.4)" }}>
                          SIMULATED
                        </span>
                      )}
                      {p.status === "DONE" && !p.simulated && (
                        <span className="text-[6px] font-mono" style={{ color: "rgba(80,100,150,0.4)" }}>
                          {p.provider}/{p.model}
                        </span>
                      )}
                    </div>

                    {/* Per-preview review — only when DONE */}
                    {p.status === "DONE" && (
                      <div className="px-2 py-1.5"
                        style={{
                          background:  "rgba(14,18,42,0.8)",
                          borderTop:   `1px solid ${REVIEW_META[p.reviewState].borderColor}`,
                        }}>
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-[7px] font-mono"
                            style={{ color: REVIEW_META[p.reviewState].color }}>
                            {REVIEW_META[p.reviewState].label}
                          </span>
                          <div className="ml-auto flex gap-1 shrink-0">
                            {p.reviewState !== "REVIEWED" && (
                              <button
                                onClick={() => setPreviewReview(idx, "REVIEWED")}
                                className="text-[6px] font-mono px-1.5 py-0.5 rounded opacity-70 hover:opacity-100"
                                style={{
                                  background: "rgba(74,222,128,0.07)",
                                  border:     "1px solid rgba(74,222,128,0.25)",
                                  color:      "rgba(74,222,128,0.8)",
                                }}>
                                ✓ Reviewed
                              </button>
                            )}
                            {p.reviewState !== "NEEDS_REVISION" && (
                              <button
                                onClick={() => setPreviewReview(idx, "NEEDS_REVISION")}
                                className="text-[6px] font-mono px-1.5 py-0.5 rounded opacity-70 hover:opacity-100"
                                style={{
                                  background: "rgba(251,191,36,0.07)",
                                  border:     "1px solid rgba(251,191,36,0.25)",
                                  color:      "rgba(251,191,36,0.8)",
                                }}>
                                ↻ Needs Revision
                              </button>
                            )}
                            {p.reviewState !== "NOT_REVIEWED" && (
                              <button
                                onClick={() => setPreviewReview(idx, "NOT_REVIEWED")}
                                className="text-[6px] font-mono px-0.5 py-0.5 rounded opacity-50 hover:opacity-80"
                                style={{
                                  color:  "rgba(140,185,255,0.7)",
                                  border: "1px solid rgba(80,120,200,0.2)",
                                }}>
                                CLR
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-[6px] font-mono mt-0.5" style={{ color: "rgba(70,90,140,0.4)" }}>
                          Save individually via Single-Worker Preview panel
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

// ── Business Idea Intake Panel ───────────────────────────────────

function BusinessIdeaIntakePanel({
  onFeedEntry,
  onCreateMission,
  onRunDryRun,
  onRefine,
  demoMode,
}: {
  onFeedEntry:     (type: string, msg: string) => void;
  onCreateMission: (cmd: string) => void;
  onRunDryRun:     (blueprint: BusinessConceptBlueprint) => void;
  onRefine?:       () => void;
  demoMode?:       boolean;
}) {
  const [rawIdea,        setRawIdea]        = useState("");
  const [targetCustomer, setTargetCustomer] = useState("");
  const [revenueModel,   setRevenueModel]   = useState("");
  const [constraints,    setConstraints]    = useState("");
  const [blueprint,      setBlueprint]      = useState<BusinessConceptBlueprint | null>(null);
  const [collapsed,      setCollapsed]      = useState(false);
  const [deptExpanded,   setDeptExpanded]   = useState<Set<string>>(() => new Set());

  if (demoMode) return null;

  const canAnalyze = rawIdea.trim().length >= 10;

  const handleAnalyze = () => {
    if (!canAnalyze) return;
    const bp = buildConceptBlueprint(rawIdea, targetCustomer, revenueModel, undefined, constraints);
    setBlueprint(bp);
    setDeptExpanded(new Set());
    onFeedEntry("Blueprint", `Concept brief generated for "${bp.conceptName}" — ${bp.recommendedDepartments.length} departments delegated`);
  };

  const handleRefine = () => {
    setBlueprint(null);
    onRefine?.();
    onFeedEntry("Blueprint", "Returning to idea refinement phase");
  };

  const handleCreateMission = () => {
    if (!blueprint) return;
    const cmd = blueprint.rawIdea.length > 200 ? blueprint.rawIdea.slice(0, 200) : blueprint.rawIdea;
    onCreateMission(cmd);
    onFeedEntry("Blueprint", `Mission created from blueprint: "${blueprint.conceptName}"`);
  };

  const toggleDept = (id: string) => {
    setDeptExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const riskColor = (r: BusinessRiskLevel) =>
    r === "HIGH" ? "#f87171" : r === "MEDIUM" ? "#fbbf24" : "#4ade80";
  const viabilityColor = (v: BusinessViabilityStage) =>
    v === "PROMISING"      ? "#4ade80" :
    v === "HIGH_RISK"      ? "#f87171" :
    v === "NEEDS_RESEARCH" ? "#fbbf24" : "rgba(140,185,255,0.6)";
  const approvalColor = (a: BlueprintApproval) =>
    a === "READY_FOR_DRY_RUN_DELEGATION" ? "#4ade80" :
    a === "RESEARCH_FIRST"               ? "#fbbf24" : "rgba(140,185,255,0.6)";
  const priorityColor = (p: BlueprintPriority) =>
    p === "HIGH" ? "#f87171" : p === "MEDIUM" ? "#fbbf24" : "rgba(100,160,255,0.5)";

  return (
    <div className="rounded space-y-1.5"
      style={{
        background: "rgba(16,20,44,0.7)",
        border:     "1px solid rgba(251,191,36,0.15)",
        padding:    "10px",
      }}>

      {/* Header */}
      <div className="flex items-center gap-2 cursor-pointer select-none"
        onClick={() => setCollapsed(p => !p)}>
        <Lightbulb className="w-3.5 h-3.5 shrink-0" style={{ color: "#fbbf24" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(251,191,36,0.7)" }}>
          Business Idea Intake
        </span>
        <span className="ml-auto text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
          {collapsed ? "▶" : "▼"}
        </span>
      </div>

      {!collapsed && (
        <>
          {!blueprint ? (
            <div className="space-y-2 pt-1">
              <textarea
                value={rawIdea}
                onChange={e => setRawIdea(e.target.value)}
                placeholder="Describe your business idea…"
                rows={4}
                className="w-full resize-none outline-none text-[10px] font-mono px-2 py-2 rounded placeholder:opacity-30"
                style={{
                  color:      "rgba(180,205,255,0.85)",
                  background: "rgba(10,14,38,0.7)",
                  border:     "1px solid rgba(50,65,110,0.4)",
                  lineHeight: 1.65,
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              />

              <input
                type="text"
                value={targetCustomer}
                onChange={e => setTargetCustomer(e.target.value)}
                placeholder="Target customer (optional)…"
                className="w-full outline-none text-[10px] font-mono px-2 py-1.5 rounded placeholder:opacity-30"
                style={{
                  color:      "rgba(180,205,255,0.85)",
                  background: "rgba(10,14,38,0.7)",
                  border:     "1px solid rgba(50,65,110,0.4)",
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              />

              <input
                type="text"
                value={revenueModel}
                onChange={e => setRevenueModel(e.target.value)}
                placeholder="Revenue model (optional)…"
                className="w-full outline-none text-[10px] font-mono px-2 py-1.5 rounded placeholder:opacity-30"
                style={{
                  color:      "rgba(180,205,255,0.85)",
                  background: "rgba(10,14,38,0.7)",
                  border:     "1px solid rgba(50,65,110,0.4)",
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              />

              <input
                type="text"
                value={constraints}
                onChange={e => setConstraints(e.target.value)}
                placeholder="Known constraints (optional)…"
                className="w-full outline-none text-[10px] font-mono px-2 py-1.5 rounded placeholder:opacity-30"
                style={{
                  color:      "rgba(180,205,255,0.85)",
                  background: "rgba(10,14,38,0.7)",
                  border:     "1px solid rgba(50,65,110,0.4)",
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              />

              <button
                onClick={handleAnalyze}
                disabled={!canAnalyze}
                className="w-full text-[10px] font-mono font-bold py-1.5 px-3 rounded transition-all"
                style={{
                  background: canAnalyze ? "rgba(251,191,36,0.08)" : "rgba(30,35,60,0.4)",
                  border:     `1px solid ${canAnalyze ? "rgba(251,191,36,0.35)" : "rgba(50,65,110,0.3)"}`,
                  color:      canAnalyze ? "rgba(251,191,36,0.85)" : "rgba(80,100,150,0.4)",
                  cursor:     canAnalyze ? "pointer" : "not-allowed",
                }}
              >
                Analyze Business Concept
              </button>

              <p className="text-[9px] font-mono text-center" style={{ color: "rgba(80,100,150,0.4)" }}>
                Planning only — no execution, no tools
              </p>
            </div>
          ) : (
            <div className="space-y-2 pt-1">

              {/* Concept name + summary */}
              <div className="px-2 py-1.5 rounded"
                style={{ background: "rgba(10,14,38,0.6)", border: "1px solid rgba(251,191,36,0.18)" }}>
                <div className="text-[10px] font-mono font-bold mb-0.5" style={{ color: "#fbbf24" }}>
                  {blueprint.conceptName}
                </div>
                <div className="text-[9px] font-mono leading-relaxed" style={{ color: "rgba(180,210,255,0.6)" }}>
                  {blueprint.oneLineSummary}
                </div>
              </div>

              {/* Risk + Viability badges */}
              <div className="flex gap-1 flex-wrap">
                <span className="text-[8px] font-mono px-1.5 py-0.5 rounded"
                  style={{
                    background: `${riskColor(blueprint.riskLevel)}14`,
                    border:     `1px solid ${riskColor(blueprint.riskLevel)}44`,
                    color:      riskColor(blueprint.riskLevel),
                  }}>
                  {blueprint.riskLevel} RISK
                </span>
                <span className="text-[8px] font-mono px-1.5 py-0.5 rounded"
                  style={{
                    background: `${viabilityColor(blueprint.viabilityStage)}14`,
                    border:     `1px solid ${viabilityColor(blueprint.viabilityStage)}44`,
                    color:      viabilityColor(blueprint.viabilityStage),
                  }}>
                  {blueprint.viabilityStage.replace(/_/g, " ")}
                </span>
              </div>

              {/* Problem + Solution */}
              <div>
                <div className="text-[8px] font-mono mb-0.5 tracking-widest"
                  style={{ color: "rgba(80,100,150,0.5)" }}>PROBLEM</div>
                <div className="text-[9px] font-mono leading-relaxed"
                  style={{ color: "rgba(160,190,240,0.65)" }}>
                  {blueprint.problem}
                </div>
              </div>

              <div>
                <div className="text-[8px] font-mono mb-0.5 tracking-widest"
                  style={{ color: "rgba(80,100,150,0.5)" }}>PROPOSED SOLUTION</div>
                <div className="text-[9px] font-mono leading-relaxed"
                  style={{ color: "rgba(160,190,240,0.65)" }}>
                  {blueprint.proposedSolution}
                </div>
              </div>

              {/* Customer + Revenue */}
              <div className="grid grid-cols-2 gap-1">
                <div className="px-1.5 py-1 rounded"
                  style={{ background: "rgba(10,14,38,0.4)", border: "1px solid rgba(50,65,110,0.2)" }}>
                  <div className="text-[8px] font-mono mb-0.5 tracking-wider"
                    style={{ color: "rgba(80,100,150,0.5)" }}>CUSTOMER</div>
                  <div className="text-[9px] font-mono leading-relaxed"
                    style={{ color: "rgba(160,190,240,0.7)" }}>
                    {blueprint.targetCustomer}
                  </div>
                </div>
                <div className="px-1.5 py-1 rounded"
                  style={{ background: "rgba(10,14,38,0.4)", border: "1px solid rgba(50,65,110,0.2)" }}>
                  <div className="text-[8px] font-mono mb-0.5 tracking-wider"
                    style={{ color: "rgba(80,100,150,0.5)" }}>REVENUE</div>
                  <div className="text-[9px] font-mono leading-relaxed"
                    style={{ color: "rgba(160,190,240,0.7)" }}>
                    {blueprint.revenueHypothesis}
                  </div>
                </div>
              </div>

              {/* Departments */}
              <div>
                <div className="text-[8px] font-mono mb-1 tracking-widest"
                  style={{ color: "rgba(80,100,150,0.5)" }}>
                  DEPARTMENTS ({blueprint.recommendedDepartments.length})
                </div>
                <div className="space-y-1">
                  {blueprint.recommendedDepartments.map(d => {
                    const wc      = WORKER_REGISTRY.find(w => w.id === d.workerId)?.color ?? "#64a0ff";
                    const isOpen  = deptExpanded.has(d.workerId);
                    return (
                      <div key={d.workerId} className="rounded overflow-hidden"
                        style={{ border: `1px solid ${wc}22`, background: "rgba(10,14,38,0.4)" }}>
                        <button
                          className="w-full flex items-center gap-1.5 px-1.5 py-1 text-left"
                          onClick={() => toggleDept(d.workerId)}
                        >
                          <span className="text-[9px] font-mono font-bold truncate"
                            style={{ color: wc + "cc" }}>
                            {d.workerName}
                          </span>
                          <span className="shrink-0 text-[7px] font-mono px-1 py-0.5 rounded"
                            style={{
                              color:      priorityColor(d.priority),
                              background: priorityColor(d.priority) + "18",
                              border:     `1px solid ${priorityColor(d.priority)}30`,
                            }}>
                            {d.priority}
                          </span>
                          <ChevronRight className={`w-3 h-3 ml-auto shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                            style={{ color: "rgba(80,110,170,0.45)" }} />
                        </button>
                        {isOpen && (
                          <div className="px-1.5 pb-1.5 space-y-1"
                            style={{ borderTop: `1px solid ${wc}18` }}>
                            <div className="text-[8px] font-mono leading-relaxed pt-1"
                              style={{ color: "rgba(120,155,210,0.55)" }}>
                              {d.reason}
                            </div>
                            <div className="space-y-0.5">
                              {d.questionsToAnswer.map((q, qi) => (
                                <div key={qi} className="text-[8px] font-mono"
                                  style={{ color: "rgba(100,140,200,0.4)" }}>
                                  · {q}
                                </div>
                              ))}
                            </div>
                            <div className="text-[8px] font-mono italic"
                              style={{ color: "rgba(80,110,160,0.4)" }}>
                              Output: {d.expectedOutput}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Atlas Questions */}
              <div>
                <div className="text-[8px] font-mono mb-1 tracking-widest"
                  style={{ color: "rgba(80,100,150,0.5)" }}>ATLAS QUESTIONS</div>
                <div className="space-y-1">
                  {blueprint.atlasQuestions.map((q, i) => (
                    <div key={i} className="text-[9px] font-mono leading-relaxed"
                      style={{ color: "rgba(120,175,255,0.5)" }}>
                      {i + 1}. {q}
                    </div>
                  ))}
                </div>
              </div>

              {/* Atlas Recommendation */}
              <div className="px-2 py-1.5 rounded"
                style={{
                  background: `${approvalColor(blueprint.approvalRecommendation)}08`,
                  border:     `1px solid ${approvalColor(blueprint.approvalRecommendation)}30`,
                }}>
                <div className="text-[8px] font-mono mb-0.5 tracking-widest"
                  style={{ color: "rgba(80,100,150,0.5)" }}>ATLAS RECOMMENDATION</div>
                <div className="text-[10px] font-mono font-bold"
                  style={{ color: approvalColor(blueprint.approvalRecommendation) }}>
                  {blueprint.approvalRecommendation.replace(/_/g, " ")}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex gap-1.5 pt-0.5">
                <button
                  onClick={handleRefine}
                  className="flex-1 text-[9px] font-mono py-1 px-2 rounded transition-all hover:opacity-80"
                  style={{
                    background: "rgba(14,18,40,0.5)",
                    border:     "1px solid rgba(50,65,110,0.35)",
                    color:      "rgba(140,185,255,0.6)",
                  }}
                >
                  Refine Idea
                </button>
                <button
                  onClick={handleCreateMission}
                  className="flex-1 text-[9px] font-mono py-1 px-2 rounded transition-all hover:opacity-80"
                  style={{
                    background: "rgba(251,191,36,0.08)",
                    border:     "1px solid rgba(251,191,36,0.3)",
                    color:      "rgba(251,191,36,0.8)",
                  }}
                >
                  Create Mission
                </button>
              </div>

              <button
                onClick={() => onRunDryRun(blueprint)}
                className="w-full text-[9px] font-mono font-bold py-1.5 px-3 rounded transition-all hover:opacity-90"
                style={{
                  background: "rgba(34,211,238,0.07)",
                  border:     "1px solid rgba(34,211,238,0.3)",
                  color:      "rgba(34,211,238,0.8)",
                }}
              >
                Run Department Dry-Run
              </button>

              <div className="text-[8px] font-mono text-center"
                style={{ color: "rgba(70,90,130,0.3)" }}>
                {new Date(blueprint.createdAt).toLocaleTimeString()}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Blueprint Department Dry-Run Panel ───────────────────────────

function buildDeptMissionDesc(bp: BusinessConceptBlueprint, dept: DepartmentDelegation): string {
  return [
    `Business Concept: ${bp.conceptName}`,
    ``,
    `Core Idea: ${bp.rawIdea.slice(0, 200)}`,
    `Problem: ${bp.problem}`,
    `Solution: ${bp.proposedSolution.slice(0, 150)}`,
    `Target Customer: ${bp.targetCustomer}`,
    `Revenue Hypothesis: ${bp.revenueHypothesis}`,
    `Risk: ${bp.riskLevel} | Viability: ${bp.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `Your Department: ${dept.department}`,
    `Your Role: ${dept.reason}`,
    ``,
    `Questions to Address:`,
    ...dept.questionsToAnswer.map((q, i) => `${i + 1}. ${q}`),
    ``,
    `Expected Output: ${dept.expectedOutput}`,
  ].join("\n").slice(0, 800);
}

function buildAtlasSynthesisMissionDesc(
  bp:       BusinessConceptBlueprint,
  previews: BlueprintDeptPreview[],
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `Business Concept: ${bp.conceptName}`,
    `Core Idea: ${bp.rawIdea.slice(0, 160)}`,
    `Problem: ${bp.problem.slice(0, 100)}`,
    `Solution: ${bp.proposedSolution.slice(0, 100)}`,
    `Customer: ${bp.targetCustomer}`,
    `Revenue: ${bp.revenueHypothesis.slice(0, 80)}`,
    `Risk: ${bp.riskLevel} | Viability: ${bp.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `SYNTHESIS TASK: You are Atlas. Read all department outputs. Produce a structured Executive Decision Report with: Executive Summary, Final Recommendation (GO/NO-GO/REFINE/RESEARCH FIRST), Rationale, Dept summaries, Conflicts, Top 3 risks, Unknowns, Suggested customer/positioning/MVP/revenue, Next actions (3-5), Approval requirements.`,
    `End every report with: "DRAFT ONLY — NOT EXECUTED — HUMAN APPROVAL REQUIRED"`,
  ].join("\n").slice(0, 800);

  const deptLines: string[] = [];
  for (const p of previews) {
    const w        = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    const callSign = w?.charter.callSign ?? p.dept.department.toUpperCase().slice(0, 12);
    const identity = w?.charter.identityName ?? p.dept.workerName;
    const reviewLabel = p.review === "REVIEWED" ? "REVIEWED"
      : p.review === "NEEDS_REVISION" ? "NEEDS REVISION" : "PENDING REVIEW";
    if (p.status === "DONE" && p.output.trim()) {
      deptLines.push(`[${callSign} — ${identity} | ${p.dept.department} | ${reviewLabel}]`);
      deptLines.push(p.output.slice(0, 380));
      deptLines.push("---");
    } else if (p.status === "FAILED") {
      deptLines.push(`[${callSign} — ${identity} | FAILED: ${p.error ?? "no output"}]`);
      deptLines.push("---");
    } else if (p.status === "CANCELLED") {
      deptLines.push(`[${callSign} — ${identity} | CANCELLED — no output]`);
      deptLines.push("---");
    }
  }
  return {
    missionDesc,
    extraContext: deptLines.join("\n").slice(0, 7000),
  };
}

// ── Execution Planning Blueprint context builder ─────────────────

function buildExecutionPlanningContext(
  blueprint:   BusinessConceptBlueprint,
  previews:    BlueprintDeptPreview[],
  synthOutput: string,
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `EXECUTION PLANNING BLUEPRINT REQUEST`,
    ``,
    `Business Concept: ${blueprint.conceptName}`,
    `Core Idea: ${blueprint.rawIdea.slice(0, 180)}`,
    `Problem: ${blueprint.problem.slice(0, 120)}`,
    `Solution: ${blueprint.proposedSolution.slice(0, 120)}`,
    `Customer: ${blueprint.targetCustomer}`,
    `Revenue Hypothesis: ${blueprint.revenueHypothesis.slice(0, 100)}`,
    `Risk: ${blueprint.riskLevel} | Viability: ${blueprint.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `HUMAN DECISION: Direction has been APPROVED. Atlas Synthesis Decision Report was reviewed and approved.`,
    ``,
    `PLANNING TASK: You are Atlas acting as Chief Strategy Officer. Produce a structured Execution Planning Blueprint. This is DRAFT ONLY — no execution, no worker activation, no external actions.`,
    ``,
    `Your blueprint MUST include these 15 sections:`,
    `1. Objective`,
    `2. Final Approved Direction`,
    `3. Scope Boundaries (in-scope and out-of-scope)`,
    `4. Workstreams`,
    `5. Department Responsibilities`,
    `6. Milestones`,
    `7. Task Breakdown`,
    `8. Dependencies`,
    `9. Risks and Blockers`,
    `10. Human Decisions Required`,
    `11. Required Assets / Access / Tools`,
    `12. Suggested First 7 Days`,
    `13. Suggested First 30 Days`,
    `14. Execution Gate Requirements`,
    `15. Safety Note: Draft only — No execution performed — Workers not activated — External actions locked`,
    ``,
    `End with: "EXECUTION PLANNING BLUEPRINT — DRAFT ONLY — NOT EXECUTED — HUMAN APPROVAL REQUIRED"`,
  ].join("\n").slice(0, 800);

  const contextLines: string[] = [];

  if (synthOutput.trim()) {
    contextLines.push("=== ATLAS SYNTHESIS DECISION REPORT (APPROVED) ===");
    contextLines.push(synthOutput.slice(0, 2200));
    contextLines.push("---");
  }

  contextLines.push("=== DEPARTMENT ANALYSIS OUTPUTS ===");
  for (const p of previews) {
    const w        = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    const callSign = w?.charter.callSign ?? p.dept.department.toUpperCase().slice(0, 12);
    const identity = w?.charter.identityName ?? p.dept.workerName;
    const reviewLabel = p.review === "REVIEWED" ? "REVIEWED"
      : p.review === "NEEDS_REVISION" ? "NEEDS REVISION" : "PENDING REVIEW";
    if (p.status === "DONE" && p.output.trim()) {
      contextLines.push(`[${callSign} — ${identity} | ${p.dept.department} | ${reviewLabel}]`);
      contextLines.push(p.output.slice(0, 300));
      contextLines.push("---");
    }
  }

  contextLines.push("=== EXECUTION GATE STATUS ===");
  contextLines.push("executionEnabled: false — execution gate locked — no workers activated — planning only");

  return {
    missionDesc,
    extraContext: contextLines.join("\n").slice(0, 7000),
  };
}

// ── Atlas Synthesis Decision Report ─────────────────────────────

const SYNTHESIS_DECISION_META: Record<SynthesisDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:       { label: "NOT REVIEWED — HUMAN DECISION REQUIRED",    color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_DIRECTION: { label: "DIRECTION APPROVED — STILL NOT EXECUTED",   color: "rgba(74,222,128,0.8)",   border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:     { label: "NEEDS REVISION — SEND BACK TO DEPARTMENTS", color: "rgba(248,113,113,0.7)",  border: "rgba(248,113,113,0.22)", bg: "rgba(248,113,113,0.05)" },
  REJECTED:           { label: "REJECTED — DO NOT PROCEED",                  color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

function AtlasSynthesisSection({
  blueprint,
  previews,
  onFeedEntry,
}: {
  blueprint:   BusinessConceptBlueprint;
  previews:    BlueprintDeptPreview[];
  onFeedEntry: (type: string, msg: string) => void;
}) {
  const [synthStatus,    setSynthStatus]    = useState<SynthesisStatus>("IDLE");
  const [synthOutput,    setSynthOutput]    = useState<string>("");
  const [synthProvider,  setSynthProvider]  = useState("unknown");
  const [synthModel,     setSynthModel]     = useState("unknown");
  const [synthSimulated, setSynthSimulated] = useState(false);
  const [synthDecision,  setSynthDecision]  = useState<SynthesisDecision>("NOT_REVIEWED");
  const [synthNote,      setSynthNote]      = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker   = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const donePreviews  = previews.filter(p => p.status === "DONE" && p.output.trim());
  const incompletePreviews = previews.filter(p => p.status === "FAILED" || p.status === "CANCELLED");
  const hasIncomplete = incompletePreviews.length > 0;
  const canGenerate   = synthStatus === "IDLE" && donePreviews.length > 0;
  const isStreaming   = synthStatus === "STREAMING";
  const isDone        = synthStatus === "DONE";
  const dm            = SYNTHESIS_DECISION_META[synthDecision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setSynthStatus("STREAMING");
    setSynthOutput("");
    setSynthDecision("NOT_REVIEWED");
    setSynthNote("");
    onFeedEntry("Atlas", `Atlas synthesis requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildAtlasSynthesisMissionDesc(blueprint, previews);
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Atlas Synthesis: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";
      let   accumulated  = "";
      let   currentEvent = "";
      let   streamDone   = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setSynthProvider(String(json.provider ?? "unknown"));
                  setSynthModel(String(json.model ?? "unknown"));
                  setSynthSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setSynthOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") accumulated = json.finalText;
                  setSynthOutput(accumulated);
                  setSynthProvider(String(json.provider ?? "unknown"));
                  setSynthModel(String(json.model ?? "unknown"));
                  setSynthSimulated(json.simulated === true);
                  streamDone = true;
                  setSynthStatus("DONE");
                  onFeedEntry("Atlas", "Atlas synthesis completed — no execution performed");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (!streamDone && !abort.signal.aborted) {
        setSynthStatus("FAILED");
        onFeedEntry("System", "Atlas synthesis failed — incomplete stream");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setSynthStatus("CANCELLED");
        onFeedEntry("Atlas", "Atlas synthesis cancelled");
        return;
      }
      const msg = e instanceof Error ? e.message : "Unknown error";
      setSynthStatus("FAILED");
      onFeedEntry("System", `Atlas synthesis failed: ${msg}`);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setSynthStatus("IDLE");
    setSynthOutput("");
    setSynthDecision("NOT_REVIEWED");
    setSynthNote("");
  };

  const handleDecision = (d: SynthesisDecision) => {
    setSynthDecision(d);
    const msg = d === "APPROVED_DIRECTION" ? "Synthesis direction approved — execution remains locked"
      : d === "NEEDS_REVISION"             ? "Synthesis marked needs revision"
      : d === "REJECTED"                   ? "Synthesis rejected"
      : "Synthesis decision cleared";
    onFeedEntry("Atlas", msg);
  };

  return (
    <div className="rounded space-y-2"
      style={{
        background: "rgba(10,14,32,0.85)",
        border:     "1px solid rgba(100,160,255,0.18)",
        padding:    "10px",
      }}>

      {/* Panel header */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full led-pulse shrink-0" style={{ backgroundColor: atlasWorker.color }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(140,185,255,0.85)" }}>
          Atlas Synthesis Decision Report
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.15)",
            color:      "rgba(248,113,113,0.45)",
          }}>
          DRAFT ONLY
        </span>
      </div>

      {/* Context row — departments used */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[7px] font-mono" style={{ color: "rgba(80,100,150,0.55)" }}>
          {donePreviews.length} dept draft{donePreviews.length !== 1 ? "s" : ""} available for synthesis
        </span>
        {hasIncomplete && (
          <span className="text-[7px] font-mono px-1.5 py-0.5 rounded"
            style={{
              background: "rgba(251,191,36,0.07)",
              border:     "1px solid rgba(251,191,36,0.2)",
              color:      "rgba(251,191,36,0.6)",
            }}>
            ⚠ {incompletePreviews.length} dept{incompletePreviews.length !== 1 ? "s" : ""} incomplete — Atlas will synthesize from available outputs
          </span>
        )}
        {donePreviews.length === 0 && (
          <span className="text-[7px] font-mono" style={{ color: "rgba(248,113,113,0.5)" }}>
            No completed department drafts — run department dry-run first
          </span>
        )}
      </div>

      {/* Generate / Cancel / Clear row */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGenerate}
          disabled={!canGenerate || isStreaming}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(100,160,255,0.08)",
            border:     "1px solid rgba(100,160,255,0.25)",
            color:      "rgba(140,185,255,0.9)",
          }}
        >
          {isStreaming ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Atlas is synthesizing department drafts…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Generate Atlas Synthesis Report
            </>
          )}
        </button>
        {isStreaming && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {(isDone || synthStatus === "FAILED" || synthStatus === "CANCELLED") && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Output area */}
      {(synthStatus !== "IDLE") && (
        <div className="rounded overflow-hidden"
          style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

          {/* Output header */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.85)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
            <div className="w-1 h-1 rounded-full shrink-0 led-pulse" style={{ backgroundColor: atlasWorker.color }} />
            <span className="text-[8px] font-mono font-bold flex-1" style={{ color: atlasWorker.color }}>
              Atlas — Executive Decision Report
            </span>
            <span className="text-[6px] font-mono shrink-0" style={{ color: "rgba(80,100,150,0.5)" }}>
              {blueprint.conceptName.length > 28 ? blueprint.conceptName.slice(0, 28) + "…" : blueprint.conceptName}
            </span>
          </div>

          {/* Output body */}
          <div className="px-2 py-2.5"
            style={{ background: "rgba(8,12,28,0.7)", maxHeight: "420px", overflowY: "auto" }}>
            {synthStatus === "FAILED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                Synthesis failed. Check your AI provider configuration and try again.
              </span>
            ) : synthStatus === "CANCELLED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                Synthesis cancelled before report was generated.
              </span>
            ) : (
              <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: "rgba(180,210,255,0.85)" }}>
                {synthOutput}
                {isStreaming && <span style={{ color: atlasWorker.color, opacity: 0.9 }}>▌</span>}
              </pre>
            )}
          </div>

          {/* Output footer */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.75)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[6px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.5)" }}>
              DRAFT ONLY — NOT EXECUTED — EXECUTION GATE LOCKED
            </span>
            {synthSimulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(251,191,36,0.4)" }}>
                SIMULATED
              </span>
            )}
            {isDone && !synthSimulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(70,90,140,0.45)" }}>
                {synthProvider}/{synthModel.length > 22 ? synthModel.slice(0, 22) + "…" : synthModel}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Decision controls — only when DONE */}
      {isDone && (
        <div className="rounded p-2.5 space-y-2"
          style={{ background: dm.bg, border: `1px solid ${dm.border}` }}>

          {/* Decision label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[8px] font-mono font-bold" style={{ color: dm.color }}>
              {dm.label}
            </span>
          </div>

          {/* Decision buttons */}
          <div className="flex items-center gap-1 flex-wrap">
            {synthDecision !== "APPROVED_DIRECTION" && (
              <button
                onClick={() => handleDecision("APPROVED_DIRECTION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Direction
              </button>
            )}
            {synthDecision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {synthDecision !== "REJECTED" && (
              <button
                onClick={() => handleDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Concept
              </button>
            )}
            {synthDecision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>

          {/* Decision note */}
          <div className="space-y-0.5">
            <span className="text-[7px] font-mono block" style={{ color: "rgba(70,90,140,0.5)" }}>
              DECISION NOTE
            </span>
            <textarea
              value={synthNote}
              onChange={e => setSynthNote(e.target.value)}
              placeholder="Add a decision note…"
              rows={2}
              className="w-full resize-none outline-none text-[8px] font-mono px-1.5 py-1 rounded placeholder:opacity-25"
              style={{
                color:      "rgba(160,190,240,0.8)",
                background: "rgba(8,11,30,0.7)",
                border:     "1px solid rgba(50,65,110,0.3)",
                caretColor: "#60a5fa",
              }}
            />
          </div>

          {/* Safety strip */}
          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
            DRAFT ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — NO ACTIONS TAKEN
          </div>

          {/* Execution Planning Blueprint — unlocked when direction approved */}
          {synthDecision === "APPROVED_DIRECTION" && (
            <ExecutionPlanningBlueprintSection
              blueprint={blueprint}
              previews={previews}
              synthOutput={synthOutput}
              onFeedEntry={onFeedEntry}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Draft Task Board context builder ────────────────────────────

function buildDraftTaskBoardContext(
  blueprint:            BusinessConceptBlueprint,
  previews:             BlueprintDeptPreview[],
  synthOutput:          string,
  execBlueprintOutput:  string,
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `DRAFT TASK BOARD REQUEST`,
    ``,
    `Business Concept: ${blueprint.conceptName}`,
    `Core Idea: ${blueprint.rawIdea.slice(0, 160)}`,
    `Problem: ${blueprint.problem.slice(0, 100)}`,
    `Solution: ${blueprint.proposedSolution.slice(0, 100)}`,
    `Customer: ${blueprint.targetCustomer}`,
    `Risk: ${blueprint.riskLevel} | Viability: ${blueprint.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `HUMAN DECISION: Execution Planning Blueprint has been APPROVED FOR PLANNING. Create a Draft Task Board.`,
    ``,
    `PLANNING TASK: You are Atlas. Convert the approved Execution Planning Blueprint into a structured Draft Task Board. This is PLANNING ONLY — no execution, no worker activation, no external actions.`,
    ``,
    `Your task board MUST include:`,
    `1. Board Summary (1–2 sentences)`,
    `2. Workstreams (group tasks by workstream)`,
    `3. For each task provide:`,
    `   - Task Name`,
    `   - Workstream`,
    `   - Suggested Owner / Worker`,
    `   - Priority (CRITICAL / HIGH / MEDIUM / LOW)`,
    `   - Effort Estimate (hours or days)`,
    `   - Dependencies (task names or NONE)`,
    `   - Acceptance Criteria (1–2 sentences)`,
    `   - Human Approval Required? (YES / NO)`,
    `   - Tool / Access Required`,
    `   - Risk Level (HIGH / MEDIUM / LOW)`,
    `   - Blocked Until (dependency or READY)`,
    `   - Status: DRAFT`,
    `4. Suggested Task Order`,
    `5. Next Planning Step`,
    ``,
    `SAFETY: Every task status must be DRAFT or NEEDS_REVIEW. No task may be marked executable, active, or dispatched.`,
    `End with: "DRAFT TASK BOARD — PLANNING ONLY — NOT EXECUTED — HUMAN APPROVAL REQUIRED"`,
  ].join("\n").slice(0, 800);

  const contextLines: string[] = [];

  if (execBlueprintOutput.trim()) {
    contextLines.push("=== APPROVED EXECUTION PLANNING BLUEPRINT ===");
    contextLines.push(execBlueprintOutput.slice(0, 2500));
    contextLines.push("---");
  }

  if (synthOutput.trim()) {
    contextLines.push("=== ATLAS SYNTHESIS DECISION REPORT (APPROVED) ===");
    contextLines.push(synthOutput.slice(0, 1200));
    contextLines.push("---");
  }

  contextLines.push("=== AVAILABLE DEPARTMENTS / WORKERS ===");
  for (const p of previews) {
    const w        = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    const callSign = w?.charter.callSign ?? p.dept.department.toUpperCase().slice(0, 12);
    const identity = w?.charter.identityName ?? p.dept.workerName;
    if (p.status === "DONE" && p.output.trim()) {
      contextLines.push(`[${callSign} — ${identity} | ${p.dept.department}]`);
      contextLines.push(`Responsibilities: ${p.dept.reason}`);
      contextLines.push(`Expected output: ${p.dept.expectedOutput}`);
      contextLines.push("---");
    }
  }

  contextLines.push("=== EXECUTION GATE STATUS ===");
  contextLines.push("executionEnabled: false — gate locked — no tasks dispatched — planning only");

  return {
    missionDesc,
    extraContext: contextLines.join("\n").slice(0, 7000),
  };
}

// ── Execution Planning Blueprint ────────────────────────────────

const EXEC_BLUEPRINT_DECISION_META: Record<ExecBlueprintDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:          { label: "AWAITING BLUEPRINT REVIEW — EXECUTION REMAINS LOCKED",    color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_FOR_PLANNING: { label: "APPROVED FOR PLANNING ONLY — EXECUTION STILL LOCKED",     color: "rgba(74,222,128,0.8)",   border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:        { label: "BLUEPRINT NEEDS REVISION — NOT APPROVED FOR PLANNING",    color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  REJECTED:              { label: "BLUEPRINT REJECTED — DO NOT PROCEED WITH THIS PLAN",       color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

function ExecutionPlanningBlueprintSection({
  blueprint,
  previews,
  synthOutput,
  onFeedEntry,
}: {
  blueprint:   BusinessConceptBlueprint;
  previews:    BlueprintDeptPreview[];
  synthOutput: string;
  onFeedEntry: (type: string, msg: string) => void;
}) {
  const [status,    setStatus]    = useState<ExecBlueprintStatus>("IDLE");
  const [output,    setOutput]    = useState<string>("");
  const [provider,  setProvider]  = useState("unknown");
  const [model,     setModel]     = useState("unknown");
  const [simulated, setSimulated] = useState(false);
  const [decision,  setDecision]  = useState<ExecBlueprintDecision>("NOT_REVIEWED");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const canGenerate = status === "IDLE";
  const isStreaming = status === "STREAMING";
  const isDone      = status === "DONE";
  const dm          = EXEC_BLUEPRINT_DECISION_META[decision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", `Execution blueprint requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildExecutionPlanningContext(blueprint, previews, synthOutput);
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Execution Blueprint: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";
      let   accumulated  = "";
      let   currentEvent = "";
      let   streamDone   = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") accumulated = json.finalText;
                  setOutput(accumulated);
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                  streamDone = true;
                  setStatus("DONE");
                  onFeedEntry("Atlas", "Execution blueprint generated — no execution performed");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (!streamDone && !abort.signal.aborted) {
        setStatus("FAILED");
        onFeedEntry("System", "Execution blueprint generation failed — incomplete stream");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Execution blueprint generation cancelled");
        return;
      }
      const msg = e instanceof Error ? e.message : "Unknown error";
      setStatus("FAILED");
      onFeedEntry("System", `Execution blueprint failed: ${msg}`);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("IDLE");
    setOutput("");
    setDecision("NOT_REVIEWED");
  };

  const handleBlueprintDecision = (d: ExecBlueprintDecision) => {
    setDecision(d);
    const msg = d === "APPROVED_FOR_PLANNING" ? "Execution blueprint approved for planning only — execution remains locked"
      : d === "NEEDS_REVISION"                ? "Execution blueprint marked needs revision"
      : d === "REJECTED"                      ? "Execution blueprint rejected"
      : "Execution blueprint decision cleared";
    onFeedEntry("Atlas", msg);
  };

  return (
    <div className="rounded space-y-2 mt-2"
      style={{
        background: "rgba(6,10,26,0.95)",
        border:     "1px solid rgba(74,222,128,0.15)",
        padding:    "10px",
      }}>

      {/* Panel header */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full led-pulse shrink-0" style={{ backgroundColor: atlasWorker.color }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(140,185,255,0.85)" }}>
          Execution Planning Blueprint
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.15)",
            color:      "rgba(248,113,113,0.45)",
          }}>
          DRAFT ONLY
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(74,222,128,0.05)",
            border:     "1px solid rgba(74,222,128,0.15)",
            color:      "rgba(74,222,128,0.5)",
          }}>
          DIRECTION APPROVED
        </span>
      </div>

      {/* Subtitle */}
      <div className="text-[7.5px] font-mono" style={{ color: "rgba(100,130,180,0.6)" }}>
        Draft-only plan. No execution. Human approval required.
      </div>

      {/* Generate / Cancel / Clear row */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGenerate}
          disabled={!canGenerate || isStreaming}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(74,222,128,0.07)",
            border:     "1px solid rgba(74,222,128,0.22)",
            color:      "rgba(120,220,160,0.9)",
          }}
        >
          {isStreaming ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Atlas is drafting the execution blueprint…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Generate Execution Blueprint
            </>
          )}
        </button>
        {isStreaming && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {(isDone || status === "FAILED" || status === "CANCELLED") && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Output area */}
      {status !== "IDLE" && (
        <div className="rounded overflow-hidden"
          style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

          {/* Output header */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.85)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
            <div className="w-1 h-1 rounded-full shrink-0 led-pulse" style={{ backgroundColor: atlasWorker.color }} />
            <span className="text-[8px] font-mono font-bold flex-1" style={{ color: atlasWorker.color }}>
              Atlas — Execution Planning Blueprint
            </span>
            <span className="text-[6px] font-mono shrink-0" style={{ color: "rgba(80,100,150,0.5)" }}>
              {blueprint.conceptName.length > 28 ? blueprint.conceptName.slice(0, 28) + "…" : blueprint.conceptName}
            </span>
          </div>

          {/* Output body */}
          <div className="px-2 py-2.5"
            style={{ background: "rgba(8,12,28,0.7)", maxHeight: "480px", overflowY: "auto" }}>
            {status === "FAILED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                Blueprint generation failed. Check your AI provider configuration and try again.
              </span>
            ) : status === "CANCELLED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                Blueprint generation cancelled before completing.
              </span>
            ) : (
              <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: "rgba(180,210,255,0.85)" }}>
                {output}
                {isStreaming && <span style={{ color: atlasWorker.color, opacity: 0.9 }}>▌</span>}
              </pre>
            )}
          </div>

          {/* Output footer */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.75)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[6px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.5)" }}>
              DRAFT ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED
            </span>
            {simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(251,191,36,0.4)" }}>
                SIMULATED
              </span>
            )}
            {isDone && !simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(70,90,140,0.45)" }}>
                {provider}/{model.length > 22 ? model.slice(0, 22) + "…" : model}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Decision controls — only when DONE */}
      {isDone && (
        <div className="rounded p-2.5 space-y-2"
          style={{ background: dm.bg, border: `1px solid ${dm.border}` }}>

          {/* Decision label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[8px] font-mono font-bold" style={{ color: dm.color }}>
              {dm.label}
            </span>
          </div>

          {/* Decision buttons */}
          <div className="flex items-center gap-1 flex-wrap">
            {decision !== "APPROVED_FOR_PLANNING" && (
              <button
                onClick={() => handleBlueprintDecision("APPROVED_FOR_PLANNING")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Blueprint
              </button>
            )}
            {decision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleBlueprintDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {decision !== "REJECTED" && (
              <button
                onClick={() => handleBlueprintDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Blueprint
              </button>
            )}
            {decision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleBlueprintDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>

          {/* Safety strip */}
          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
            DRAFT ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED — NO EXTERNAL ACTIONS
          </div>

          {/* Draft Task Board — unlocked when blueprint is approved */}
          {decision === "APPROVED_FOR_PLANNING" && (
            <DraftTaskBoardSection
              blueprint={blueprint}
              previews={previews}
              synthOutput={synthOutput}
              execBlueprintOutput={output}
              onFeedEntry={onFeedEntry}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Worker Briefs context builder ───────────────────────────────

function buildWorkerBriefsContext(
  blueprint:           BusinessConceptBlueprint,
  previews:            BlueprintDeptPreview[],
  synthOutput:         string,
  execBlueprintOutput: string,
  taskBoardOutput:     string,
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `WORKER BRIEFS REQUEST`,
    ``,
    `Business Concept: ${blueprint.conceptName}`,
    `Core Idea: ${blueprint.rawIdea.slice(0, 160)}`,
    `Problem: ${blueprint.problem.slice(0, 100)}`,
    `Risk: ${blueprint.riskLevel} | Viability: ${blueprint.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `HUMAN DECISION: Draft Task Board has been APPROVED FOR PLANNING. Create Worker Briefs.`,
    ``,
    `PLANNING TASK: You are Atlas. Based on the approved task board, produce a clear brief for each relevant worker/department. This is PLANNING ONLY — briefs are informational, no execution, no tool calls, no external actions.`,
    ``,
    `For each relevant worker produce a brief with these sections:`,
    `1. Worker Name + Identity / Call Sign`,
    `2. Department`,
    `3. Mission Objective (1–2 sentences)`,
    `4. Assigned Tasks (from the task board)`,
    `5. Required Context (what they need to know)`,
    `6. Expected Outputs`,
    `7. Inputs Needed From Human`,
    `8. Tools / Access Required (when execution is eventually permitted)`,
    `9. Dependencies (which other workers or tasks they depend on)`,
    `10. Risks / Watchouts`,
    `11. Hard Boundaries (what they must NOT do — ever)`,
    `12. Human Approval Gates (what must be human-approved before action)`,
    `13. Success Criteria`,
    `14. Status: DRAFT BRIEF — NOT EXECUTABLE — EXECUTION LOCKED`,
    ``,
    `Do NOT imply the worker can act now. Every brief ends with a safety status block.`,
    `End with: "WORKER BRIEFS — DRAFT ONLY — NOT EXECUTED — HUMAN APPROVAL REQUIRED"`,
  ].join("\n").slice(0, 800);

  const contextLines: string[] = [];

  if (taskBoardOutput.trim()) {
    contextLines.push("=== APPROVED DRAFT TASK BOARD ===");
    contextLines.push(taskBoardOutput.slice(0, 2000));
    contextLines.push("---");
  }

  if (execBlueprintOutput.trim()) {
    contextLines.push("=== APPROVED EXECUTION PLANNING BLUEPRINT ===");
    contextLines.push(execBlueprintOutput.slice(0, 1200));
    contextLines.push("---");
  }

  contextLines.push("=== WORKER CHARTERS ===");
  for (const p of previews) {
    const w = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    if (!w) continue;
    const c = w.charter;
    contextLines.push(`[${c.callSign} — ${c.identityName} | ${p.dept.department}]`);
    contextLines.push(`Primary Duty: ${c.primaryDuty}`);
    contextLines.push(`Specialist Brain: ${c.specialistBrain}`);
    contextLines.push(`Decision Lens: ${c.decisionLens.slice(0, 2).join("; ")}`);
    contextLines.push(`Core Responsibilities: ${c.coreResponsibilities.slice(0, 3).join("; ")}`);
    contextLines.push(`Standard Outputs: ${c.standardOutputs.slice(0, 2).join("; ")}`);
    contextLines.push(`Hard Boundaries: ${c.hardBoundaries.slice(0, 2).join("; ")}`);
    contextLines.push(`Escalation Triggers: ${c.escalationTriggers.slice(0, 2).join("; ")}`);
    contextLines.push("---");
  }

  if (synthOutput.trim()) {
    contextLines.push("=== ATLAS SYNTHESIS REPORT (APPROVED) ===");
    contextLines.push(synthOutput.slice(0, 600));
    contextLines.push("---");
  }

  contextLines.push("=== EXECUTION GATE STATUS ===");
  contextLines.push("executionEnabled: false — gate locked — briefs are planning-only — no worker may act");

  return {
    missionDesc,
    extraContext: contextLines.join("\n").slice(0, 7000),
  };
}

// ── Draft Task Board ─────────────────────────────────────────────

const TASK_BOARD_DECISION_META: Record<TaskBoardDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:          { label: "AWAITING BOARD REVIEW — EXECUTION REMAINS LOCKED",        color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_FOR_PLANNING: { label: "BOARD APPROVED FOR PLANNING ONLY — EXECUTION STILL LOCKED", color: "rgba(74,222,128,0.8)",  border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:        { label: "BOARD NEEDS REVISION — NOT APPROVED FOR PLANNING",         color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  REJECTED:              { label: "BOARD REJECTED — DO NOT PROCEED WITH THESE TASKS",          color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

function DraftTaskBoardSection({
  blueprint,
  previews,
  synthOutput,
  execBlueprintOutput,
  onFeedEntry,
}: {
  blueprint:           BusinessConceptBlueprint;
  previews:            BlueprintDeptPreview[];
  synthOutput:         string;
  execBlueprintOutput: string;
  onFeedEntry:         (type: string, msg: string) => void;
}) {
  const [status,    setStatus]    = useState<TaskBoardStatus>("IDLE");
  const [output,    setOutput]    = useState<string>("");
  const [provider,  setProvider]  = useState("unknown");
  const [model,     setModel]     = useState("unknown");
  const [simulated, setSimulated] = useState(false);
  const [decision,  setDecision]  = useState<TaskBoardDecision>("NOT_REVIEWED");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const canGenerate = status === "IDLE";
  const isStreaming = status === "STREAMING";
  const isDone      = status === "DONE";
  const dm          = TASK_BOARD_DECISION_META[decision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", `Draft task board requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildDraftTaskBoardContext(blueprint, previews, synthOutput, execBlueprintOutput);
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Draft Task Board: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";
      let   accumulated  = "";
      let   currentEvent = "";
      let   streamDone   = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") accumulated = json.finalText;
                  setOutput(accumulated);
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                  streamDone = true;
                  setStatus("DONE");
                  onFeedEntry("Atlas", "Draft task board generated — no execution performed");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (!streamDone && !abort.signal.aborted) {
        setStatus("FAILED");
        onFeedEntry("System", "Draft task board generation failed — incomplete stream");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Draft task board generation cancelled");
        return;
      }
      const msg = e instanceof Error ? e.message : "Unknown error";
      setStatus("FAILED");
      onFeedEntry("System", `Draft task board failed: ${msg}`);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("IDLE");
    setOutput("");
    setDecision("NOT_REVIEWED");
  };

  const handleBoardDecision = (d: TaskBoardDecision) => {
    setDecision(d);
    const msg = d === "APPROVED_FOR_PLANNING" ? "Draft task board approved for planning only — execution remains locked"
      : d === "NEEDS_REVISION"                ? "Draft task board marked needs revision"
      : d === "REJECTED"                      ? "Draft task board rejected"
      : "Draft task board decision cleared";
    onFeedEntry("Atlas", msg);
  };

  return (
    <div className="rounded space-y-2 mt-2"
      style={{
        background: "rgba(5,9,24,0.97)",
        border:     "1px solid rgba(100,160,255,0.13)",
        padding:    "10px",
      }}>

      {/* Panel header */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full led-pulse shrink-0" style={{ backgroundColor: atlasWorker.color }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(140,185,255,0.85)" }}>
          Draft Task Board
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.15)",
            color:      "rgba(248,113,113,0.45)",
          }}>
          DRAFT ONLY
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.05)",
            border:     "1px solid rgba(248,113,113,0.12)",
            color:      "rgba(248,113,113,0.4)",
          }}>
          NOT EXECUTED
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(100,100,200,0.05)",
            border:     "1px solid rgba(100,100,200,0.12)",
            color:      "rgba(140,140,220,0.45)",
          }}>
          WORKERS LOCKED
        </span>
      </div>

      {/* Subtitle */}
      <div className="text-[7.5px] font-mono" style={{ color: "rgba(100,130,180,0.6)" }}>
        Planning-only tasks. No execution. Human approval required before any worker can act.
      </div>

      {/* Generate / Cancel / Clear row */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGenerate}
          disabled={!canGenerate || isStreaming}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(100,160,255,0.07)",
            border:     "1px solid rgba(100,160,255,0.22)",
            color:      "rgba(140,185,255,0.9)",
          }}
        >
          {isStreaming ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Atlas is drafting the task board…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Create Draft Task Board
            </>
          )}
        </button>
        {isStreaming && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {(isDone || status === "FAILED" || status === "CANCELLED") && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Safety badges row */}
      <div className="flex gap-1.5 flex-wrap">
        {([
          { label: "EXECUTION GATE LOCKED", color: "rgba(248,113,113,0.45)", border: "rgba(248,113,113,0.15)" },
          { label: "NO TASKS DISPATCHED",   color: "rgba(248,113,113,0.35)", border: "rgba(248,113,113,0.1)"  },
        ] as { label: string; color: string; border: string }[]).map(({ label, color, border }) => (
          <span key={label} className="text-[6px] font-mono px-1 rounded"
            style={{ color, border: `1px solid ${border}`, background: "rgba(248,113,113,0.03)" }}>
            {label}
          </span>
        ))}
      </div>

      {/* Output area */}
      {status !== "IDLE" && (
        <div className="rounded overflow-hidden"
          style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

          {/* Output header */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.85)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
            <div className="w-1 h-1 rounded-full shrink-0 led-pulse" style={{ backgroundColor: atlasWorker.color }} />
            <span className="text-[8px] font-mono font-bold flex-1" style={{ color: atlasWorker.color }}>
              Atlas — Draft Task Board
            </span>
            <span className="text-[6px] font-mono shrink-0" style={{ color: "rgba(80,100,150,0.5)" }}>
              {blueprint.conceptName.length > 28 ? blueprint.conceptName.slice(0, 28) + "…" : blueprint.conceptName}
            </span>
          </div>

          {/* Output body */}
          <div className="px-2 py-2.5"
            style={{ background: "rgba(8,12,28,0.7)", maxHeight: "520px", overflowY: "auto" }}>
            {status === "FAILED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                Task board generation failed. Check your AI provider configuration and try again.
              </span>
            ) : status === "CANCELLED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                Task board generation cancelled before completing.
              </span>
            ) : (
              <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: "rgba(180,210,255,0.85)" }}>
                {output}
                {isStreaming && <span style={{ color: atlasWorker.color, opacity: 0.9 }}>▌</span>}
              </pre>
            )}
          </div>

          {/* Output footer */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.75)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[6px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.5)" }}>
              PLANNING ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED
            </span>
            {simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(251,191,36,0.4)" }}>
                SIMULATED
              </span>
            )}
            {isDone && !simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(70,90,140,0.45)" }}>
                {provider}/{model.length > 22 ? model.slice(0, 22) + "…" : model}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Decision controls — only when DONE */}
      {isDone && (
        <div className="rounded p-2.5 space-y-2"
          style={{ background: dm.bg, border: `1px solid ${dm.border}` }}>

          {/* Decision label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[8px] font-mono font-bold" style={{ color: dm.color }}>
              {dm.label}
            </span>
          </div>

          {/* Decision buttons */}
          <div className="flex items-center gap-1 flex-wrap">
            {decision !== "APPROVED_FOR_PLANNING" && (
              <button
                onClick={() => handleBoardDecision("APPROVED_FOR_PLANNING")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Board for Planning
              </button>
            )}
            {decision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleBoardDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {decision !== "REJECTED" && (
              <button
                onClick={() => handleBoardDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Board
              </button>
            )}
            {decision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleBoardDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>

          {/* Safety strip */}
          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
            PLANNING ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED — NO EXTERNAL ACTIONS
          </div>

          {/* Worker Briefs — unlocked when task board is approved */}
          {decision === "APPROVED_FOR_PLANNING" && (
            <WorkerBriefsSection
              blueprint={blueprint}
              previews={previews}
              synthOutput={synthOutput}
              execBlueprintOutput={execBlueprintOutput}
              taskBoardOutput={output}
              onFeedEntry={onFeedEntry}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Tool Access Review context builder ──────────────────────────

function buildToolAccessReviewContext(
  blueprint:           BusinessConceptBlueprint,
  previews:            BlueprintDeptPreview[],
  workerBriefsOutput:  string,
  execBlueprintOutput: string,
  taskBoardOutput:     string,
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `TOOL ACCESS REVIEW REQUEST`,
    ``,
    `Business Concept: ${blueprint.conceptName}`,
    `Core Idea: ${blueprint.rawIdea.slice(0, 140)}`,
    `Risk: ${blueprint.riskLevel} | Viability: ${blueprint.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `HUMAN DECISION: Worker Briefs have been APPROVED FOR PLANNING. Perform a Tool Access Review.`,
    ``,
    `REVIEW TASK: You are Atlas. Review the approved worker briefs and task board. For each tool, integration, file-system access, or external capability mentioned, produce a structured access review entry. This is REVIEW ONLY — no access is granted, no OAuth is started, no connections are made.`,
    ``,
    `For each tool/integration access request, produce an entry with:`,
    `1. Worker Name + Department`,
    `2. Tool / Integration Category`,
    `3. Why the Worker Needs It`,
    `4. Requested Future Access Level (Read-Only / Draft-Only / Approval-Required / Action-Enabled)`,
    `5. Current Access State (from guardrail matrix — likely NOT_CONNECTED or BLOCKED)`,
    `6. Guardrail Level (0–5)`,
    `7. Risk Level (LOW / MEDIUM / HIGH / CRITICAL)`,
    `8. Human Approval Needed Before Connection? (YES / NO)`,
    `9. Safer Alternative If Any`,
    `10. Minimum Access Required (least-privilege principle)`,
    `11. Data Sensitivity (NONE / LOW / MEDIUM / HIGH)`,
    `12. External Side Effect Risk (NONE / LOW / MEDIUM / HIGH)`,
    `13. Recommendation: BLOCK | APPROVE FOR FUTURE REVIEW | NEEDS MORE INFO | DRAFT-ONLY ACCESS ONLY`,
    ``,
    `End each entry with: "STATUS: REVIEW ONLY — NO ACCESS GRANTED — EXECUTION LOCKED"`,
    `End the full review with: "TOOL ACCESS REVIEW — REVIEW ONLY — NO CONNECTIONS MADE — HUMAN APPROVAL REQUIRED"`,
  ].join("\n").slice(0, 800);

  const guardrailLines: string[] = ["=== ATLAS INTEGRATION GUARDRAIL MATRIX ==="];
  for (const ig of ATLAS_INTEGRATIONS) {
    guardrailLines.push(
      `[${ig.name}] category:${ig.category} state:${ig.currentState} currentLevel:${ig.currentLevel} maxLevel:${ig.maxPermittedLevel} plannedLevel:${ig.plannedLevel}`,
    );
    guardrailLines.push(`  Risk: ${ig.riskNotes.slice(0, 100)}`);
    guardrailLines.push(`  Workers: ${ig.workerAssignments.join(", ")}`);
  }

  const contextLines: string[] = [];

  if (workerBriefsOutput.trim()) {
    contextLines.push("=== APPROVED WORKER BRIEFS ===");
    contextLines.push(workerBriefsOutput.slice(0, 2200));
    contextLines.push("---");
  }

  if (taskBoardOutput.trim()) {
    contextLines.push("=== APPROVED DRAFT TASK BOARD (SUMMARY) ===");
    contextLines.push(taskBoardOutput.slice(0, 800));
    contextLines.push("---");
  }

  contextLines.push(...guardrailLines);
  contextLines.push("---");

  contextLines.push("=== WORKER TOOL REQUIREMENTS (FROM CHARTERS) ===");
  for (const p of previews) {
    const w = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    if (!w) continue;
    contextLines.push(`[${w.charter.callSign} — ${w.charter.identityName} | ${p.dept.department}]`);
    if (w.toolsAllowed.length > 0) {
      contextLines.push(`  Tools Allowed: ${w.toolsAllowed.join(", ")}`);
    }
    contextLines.push(`  Hard Boundaries: ${w.charter.hardBoundaries.slice(0, 2).join("; ")}`);
    contextLines.push("---");
  }

  contextLines.push("=== EXECUTION GATE STATUS ===");
  contextLines.push("executionEnabled: false — gate locked — no access may be granted — review only");

  return {
    missionDesc,
    extraContext: contextLines.join("\n").slice(0, 7000),
  };
}

// ── Worker Briefs ────────────────────────────────────────────────

const WORKER_BRIEFS_DECISION_META: Record<WorkerBriefsDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:          { label: "AWAITING BRIEF REVIEW — EXECUTION REMAINS LOCKED",           color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_FOR_PLANNING: { label: "BRIEFS APPROVED FOR PLANNING ONLY — EXECUTION STILL LOCKED", color: "rgba(74,222,128,0.8)",   border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:        { label: "BRIEFS NEED REVISION — NOT APPROVED FOR PLANNING",            color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  REJECTED:              { label: "BRIEFS REJECTED — DO NOT PROCEED WITH THESE ASSIGNMENTS",     color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

function WorkerBriefsSection({
  blueprint,
  previews,
  synthOutput,
  execBlueprintOutput,
  taskBoardOutput,
  onFeedEntry,
}: {
  blueprint:           BusinessConceptBlueprint;
  previews:            BlueprintDeptPreview[];
  synthOutput:         string;
  execBlueprintOutput: string;
  taskBoardOutput:     string;
  onFeedEntry:         (type: string, msg: string) => void;
}) {
  const [status,    setStatus]    = useState<WorkerBriefsStatus>("IDLE");
  const [output,    setOutput]    = useState<string>("");
  const [provider,  setProvider]  = useState("unknown");
  const [model,     setModel]     = useState("unknown");
  const [simulated, setSimulated] = useState(false);
  const [decision,  setDecision]  = useState<WorkerBriefsDecision>("NOT_REVIEWED");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const canGenerate = status === "IDLE";
  const isStreaming = status === "STREAMING";
  const isDone      = status === "DONE";
  const dm          = WORKER_BRIEFS_DECISION_META[decision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", `Worker briefs requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildWorkerBriefsContext(
      blueprint, previews, synthOutput, execBlueprintOutput, taskBoardOutput,
    );
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Worker Briefs: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";
      let   accumulated  = "";
      let   currentEvent = "";
      let   streamDone   = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") accumulated = json.finalText;
                  setOutput(accumulated);
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                  streamDone = true;
                  setStatus("DONE");
                  onFeedEntry("Atlas", "Worker briefs generated — no execution performed");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (!streamDone && !abort.signal.aborted) {
        setStatus("FAILED");
        onFeedEntry("System", "Worker briefs generation failed — incomplete stream");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Worker briefs generation cancelled");
        return;
      }
      const msg = e instanceof Error ? e.message : "Unknown error";
      setStatus("FAILED");
      onFeedEntry("System", `Worker briefs failed: ${msg}`);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("IDLE");
    setOutput("");
    setDecision("NOT_REVIEWED");
  };

  const handleBriefsDecision = (d: WorkerBriefsDecision) => {
    setDecision(d);
    const msg = d === "APPROVED_FOR_PLANNING" ? "Worker briefs approved for planning only — execution remains locked"
      : d === "NEEDS_REVISION"                ? "Worker briefs marked needs revision"
      : d === "REJECTED"                      ? "Worker briefs rejected"
      : "Worker briefs decision cleared";
    onFeedEntry("Atlas", msg);
  };

  return (
    <div className="rounded space-y-2 mt-2"
      style={{
        background: "rgba(4,8,22,0.98)",
        border:     "1px solid rgba(160,120,255,0.13)",
        padding:    "10px",
      }}>

      {/* Panel header */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-2 h-2 rounded-full led-pulse shrink-0" style={{ backgroundColor: atlasWorker.color }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(140,185,255,0.85)" }}>
          Worker Briefs
        </span>
        {([
          { label: "DRAFT ONLY",           c: "rgba(248,113,113,0.45)", b: "rgba(248,113,113,0.15)" },
          { label: "NOT EXECUTED",          c: "rgba(248,113,113,0.35)", b: "rgba(248,113,113,0.1)"  },
          { label: "WORKERS LOCKED",        c: "rgba(140,140,220,0.45)", b: "rgba(100,100,200,0.12)" },
          { label: "EXECUTION GATE LOCKED", c: "rgba(248,113,113,0.35)", b: "rgba(248,113,113,0.1)"  },
          { label: "NO TOOL ACCESS",        c: "rgba(251,191,36,0.35)",  b: "rgba(251,191,36,0.1)"   },
        ] as { label: string; c: string; b: string }[]).map(({ label, c, b }) => (
          <span key={label} className="text-[6px] font-mono px-1 rounded shrink-0"
            style={{ color: c, border: `1px solid ${b}`, background: "rgba(0,0,0,0.2)" }}>
            {label}
          </span>
        ))}
      </div>

      {/* Subtitle */}
      <div className="text-[7.5px] font-mono" style={{ color: "rgba(100,130,180,0.6)" }}>
        Per-worker planning briefs. No execution. Human approval required before any worker can act.
      </div>

      {/* Generate / Cancel / Clear row */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGenerate}
          disabled={!canGenerate || isStreaming}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(160,120,255,0.07)",
            border:     "1px solid rgba(160,120,255,0.22)",
            color:      "rgba(190,160,255,0.9)",
          }}
        >
          {isStreaming ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Atlas is drafting worker briefs…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Create Worker Briefs
            </>
          )}
        </button>
        {isStreaming && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {(isDone || status === "FAILED" || status === "CANCELLED") && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Output area */}
      {status !== "IDLE" && (
        <div className="rounded overflow-hidden"
          style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

          {/* Output header */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.85)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
            <div className="w-1 h-1 rounded-full shrink-0 led-pulse" style={{ backgroundColor: atlasWorker.color }} />
            <span className="text-[8px] font-mono font-bold flex-1" style={{ color: atlasWorker.color }}>
              Atlas — Worker Briefs
            </span>
            <span className="text-[6px] font-mono shrink-0" style={{ color: "rgba(80,100,150,0.5)" }}>
              {blueprint.conceptName.length > 28 ? blueprint.conceptName.slice(0, 28) + "…" : blueprint.conceptName}
            </span>
          </div>

          {/* Output body */}
          <div className="px-2 py-2.5"
            style={{ background: "rgba(8,12,28,0.7)", maxHeight: "560px", overflowY: "auto" }}>
            {status === "FAILED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                Worker briefs generation failed. Check your AI provider configuration and try again.
              </span>
            ) : status === "CANCELLED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                Worker briefs generation cancelled before completing.
              </span>
            ) : (
              <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: "rgba(180,210,255,0.85)" }}>
                {output}
                {isStreaming && <span style={{ color: atlasWorker.color, opacity: 0.9 }}>▌</span>}
              </pre>
            )}
          </div>

          {/* Output footer */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.75)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[6px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.5)" }}>
              PLANNING ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED
            </span>
            {simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(251,191,36,0.4)" }}>
                SIMULATED
              </span>
            )}
            {isDone && !simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(70,90,140,0.45)" }}>
                {provider}/{model.length > 22 ? model.slice(0, 22) + "…" : model}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Decision controls — only when DONE */}
      {isDone && (
        <div className="rounded p-2.5 space-y-2"
          style={{ background: dm.bg, border: `1px solid ${dm.border}` }}>

          {/* Decision label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[8px] font-mono font-bold" style={{ color: dm.color }}>
              {dm.label}
            </span>
          </div>

          {/* Decision buttons */}
          <div className="flex items-center gap-1 flex-wrap">
            {decision !== "APPROVED_FOR_PLANNING" && (
              <button
                onClick={() => handleBriefsDecision("APPROVED_FOR_PLANNING")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Briefs for Planning
              </button>
            )}
            {decision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleBriefsDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {decision !== "REJECTED" && (
              <button
                onClick={() => handleBriefsDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Briefs
              </button>
            )}
            {decision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleBriefsDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>

          {/* Safety strip */}
          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
            PLANNING ONLY — NOT EXECUTED — EXECUTION GATE LOCKED — WORKERS NOT ACTIVATED — NO EXTERNAL ACTIONS
          </div>

          {/* Locked future actions — visible only when briefs are approved */}
          {/* Tool Access Review — unlocked when briefs are approved */}
          {decision === "APPROVED_FOR_PLANNING" && (
            <ToolAccessReviewSection
              blueprint={blueprint}
              previews={previews}
              workerBriefsOutput={output}
              execBlueprintOutput={execBlueprintOutput}
              taskBoardOutput={taskBoardOutput}
              onFeedEntry={onFeedEntry}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Tool Access Review ───────────────────────────────────────────

const TOOL_ACCESS_REVIEW_DECISION_META: Record<ToolAccessReviewDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:          { label: "AWAITING REVIEW — NO ACCESS GRANTED — EXECUTION LOCKED",           color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_FOR_PLANNING: { label: "REVIEW APPROVED FOR PLANNING — NO TOOLS CONNECTED — EXECUTION LOCKED", color: "rgba(74,222,128,0.8)", border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:        { label: "REVIEW NEEDS REVISION — NO ACCESS GRANTED",                        color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  REJECTED:              { label: "REVIEW REJECTED — DO NOT PROCEED WITH THESE ACCESS REQUESTS",       color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

// State label abbreviations for integration grid
const integrationStateLabel: Record<IntegrationState, string> = {
  NOT_CONNECTED:     "NOT CONNECTED",
  READ_ONLY:         "READ ONLY",
  DRAFT_ONLY:        "DRAFT ONLY",
  APPROVAL_REQUIRED: "APPROVAL REQ",
  ACTION_ENABLED:    "ENABLED",
  BLOCKED:           "BLOCKED",
};

function ToolAccessReviewSection({
  blueprint,
  previews,
  workerBriefsOutput,
  execBlueprintOutput,
  taskBoardOutput,
  onFeedEntry,
}: {
  blueprint:           BusinessConceptBlueprint;
  previews:            BlueprintDeptPreview[];
  workerBriefsOutput:  string;
  execBlueprintOutput: string;
  taskBoardOutput:     string;
  onFeedEntry:         (type: string, msg: string) => void;
}) {
  const [status,    setStatus]    = useState<ToolAccessReviewStatus>("IDLE");
  const [output,    setOutput]    = useState<string>("");
  const [provider,  setProvider]  = useState("unknown");
  const [model,     setModel]     = useState("unknown");
  const [simulated, setSimulated] = useState(false);
  const [decision,  setDecision]  = useState<ToolAccessReviewDecision>("NOT_REVIEWED");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const canGenerate = status === "IDLE";
  const isStreaming = status === "STREAMING";
  const isDone      = status === "DONE";
  const dm          = TOOL_ACCESS_REVIEW_DECISION_META[decision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", `Tool access review requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildToolAccessReviewContext(
      blueprint, previews, workerBriefsOutput, execBlueprintOutput, taskBoardOutput,
    );
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Tool Access Review: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buffer  = "";
      let   accumulated  = "";
      let   currentEvent = "";
      let   streamDone   = false;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("event: ")) {
              currentEvent = line.slice(7).trim();
            } else if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (!data) continue;
              try {
                const json = JSON.parse(data) as Record<string, unknown>;
                if (currentEvent === "meta") {
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                } else if (currentEvent === "chunk") {
                  accumulated += String(json.text ?? "");
                  setOutput(accumulated);
                } else if (currentEvent === "done") {
                  if (typeof json.finalText === "string") accumulated = json.finalText;
                  setOutput(accumulated);
                  setProvider(String(json.provider ?? "unknown"));
                  setModel(String(json.model ?? "unknown"));
                  setSimulated(json.simulated === true);
                  streamDone = true;
                  setStatus("DONE");
                  onFeedEntry("Atlas", "Tool access review generated — no access granted");
                } else if (currentEvent === "error") {
                  throw new Error(String(json.message ?? "Stream error"));
                }
              } catch (e) {
                if (currentEvent === "error") throw e;
              }
            } else if (line === "") {
              currentEvent = "";
            }
          }
        }
      } finally {
        reader.releaseLock();
      }

      if (!streamDone && !abort.signal.aborted) {
        setStatus("FAILED");
        onFeedEntry("System", "Tool access review generation failed — incomplete stream");
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Tool access review generation cancelled");
        return;
      }
      const msg = e instanceof Error ? e.message : "Unknown error";
      setStatus("FAILED");
      onFeedEntry("System", `Tool access review failed: ${msg}`);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus("IDLE");
    setOutput("");
    setDecision("NOT_REVIEWED");
  };

  const handleReviewDecision = (d: ToolAccessReviewDecision) => {
    setDecision(d);
    const msg = d === "APPROVED_FOR_PLANNING" ? "Tool access review approved for planning only — no tools connected"
      : d === "NEEDS_REVISION"                ? "Tool access review marked needs revision"
      : d === "REJECTED"                      ? "Tool access review rejected"
      : "Tool access review decision cleared";
    onFeedEntry("Atlas", msg);
  };

  return (
    <div className="rounded space-y-2 mt-2"
      style={{
        background: "rgba(4,7,20,0.99)",
        border:     "1px solid rgba(34,211,238,0.13)",
        padding:    "10px",
      }}>

      {/* Panel header */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="w-2 h-2 rounded-full led-pulse shrink-0" style={{ backgroundColor: atlasWorker.color }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(140,185,255,0.85)" }}>
          Tool Access Review
        </span>
        {([
          { label: "REVIEW ONLY",           c: "rgba(34,211,238,0.55)",  b: "rgba(34,211,238,0.15)"  },
          { label: "NO TOOLS CONNECTED",    c: "rgba(248,113,113,0.45)", b: "rgba(248,113,113,0.15)" },
          { label: "APPROVAL REQUIRED",     c: "rgba(251,191,36,0.5)",   b: "rgba(251,191,36,0.15)"  },
          { label: "EXECUTION GATE LOCKED", c: "rgba(248,113,113,0.35)", b: "rgba(248,113,113,0.1)"  },
        ] as { label: string; c: string; b: string }[]).map(({ label, c, b }) => (
          <span key={label} className="text-[6px] font-mono px-1 rounded shrink-0"
            style={{ color: c, border: `1px solid ${b}`, background: "rgba(0,0,0,0.2)" }}>
            {label}
          </span>
        ))}
      </div>

      {/* Subtitle */}
      <div className="text-[7.5px] font-mono" style={{ color: "rgba(100,130,180,0.6)" }}>
        Review future tool and integration needs. No access granted. No execution.
      </div>

      {/* Integration guardrail grid — always visible */}
      <div className="rounded overflow-hidden" style={{ border: "1px solid rgba(30,45,80,0.4)" }}>
        <div className="px-2 py-1" style={{ background: "rgba(10,14,32,0.8)", borderBottom: "1px solid rgba(30,45,80,0.3)" }}>
          <span className="text-[7px] font-mono font-bold" style={{ color: "rgba(80,110,170,0.6)" }}>
            INTEGRATION GUARDRAIL MATRIX — CURRENT STATE
          </span>
        </div>
        <div className="grid grid-cols-2 gap-0" style={{ background: "rgba(6,9,22,0.85)" }}>
          {ATLAS_INTEGRATIONS.map((ig, i) => (
            <div key={ig.id}
              className="flex items-center gap-1.5 px-2 py-1"
              style={{
                borderBottom: i < ATLAS_INTEGRATIONS.length - 2 ? "1px solid rgba(20,30,60,0.4)" : undefined,
                borderRight:  i % 2 === 0 ? "1px solid rgba(20,30,60,0.4)" : undefined,
              }}>
              <span className="text-[7px] font-mono flex-1 truncate" style={{ color: "rgba(100,130,180,0.7)" }}>
                {ig.name}
              </span>
              <span className="text-[6px] font-mono px-1 rounded shrink-0"
                style={{
                  color:      integrationStateColor(ig.currentState),
                  background: integrationStateBg(ig.currentState),
                  border:     `1px solid ${integrationStateColor(ig.currentState).replace("0.7", "0.2").replace("0.8", "0.2").replace("0.75", "0.2").replace("0.85", "0.2")}`,
                }}>
                {integrationStateLabel[ig.currentState]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Generate / Cancel / Clear row */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGenerate}
          disabled={!canGenerate || isStreaming}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(34,211,238,0.06)",
            border:     "1px solid rgba(34,211,238,0.2)",
            color:      "rgba(100,230,240,0.9)",
          }}
        >
          {isStreaming ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Atlas is reviewing tool access needs…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Create Tool Access Review
            </>
          )}
        </button>
        {isStreaming && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {(isDone || status === "FAILED" || status === "CANCELLED") && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Output area */}
      {status !== "IDLE" && (
        <div className="rounded overflow-hidden"
          style={{ border: "1px solid rgba(60,80,130,0.35)" }}>

          {/* Output header */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.85)", borderBottom: "1px solid rgba(50,65,110,0.3)" }}>
            <div className="w-1 h-1 rounded-full shrink-0 led-pulse" style={{ backgroundColor: atlasWorker.color }} />
            <span className="text-[8px] font-mono font-bold flex-1" style={{ color: atlasWorker.color }}>
              Atlas — Tool Access Review
            </span>
            <span className="text-[6px] font-mono shrink-0" style={{ color: "rgba(80,100,150,0.5)" }}>
              {blueprint.conceptName.length > 28 ? blueprint.conceptName.slice(0, 28) + "…" : blueprint.conceptName}
            </span>
          </div>

          {/* Output body */}
          <div className="px-2 py-2.5"
            style={{ background: "rgba(8,12,28,0.7)", maxHeight: "520px", overflowY: "auto" }}>
            {status === "FAILED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                Tool access review failed. Check your AI provider configuration and try again.
              </span>
            ) : status === "CANCELLED" ? (
              <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                Tool access review cancelled before completing.
              </span>
            ) : (
              <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: "rgba(180,210,255,0.85)" }}>
                {output}
                {isStreaming && <span style={{ color: atlasWorker.color, opacity: 0.9 }}>▌</span>}
              </pre>
            )}
          </div>

          {/* Output footer */}
          <div className="flex items-center gap-2 px-2 py-1"
            style={{ background: "rgba(14,18,40,0.75)", borderTop: "1px solid rgba(50,65,110,0.25)" }}>
            <span className="text-[6px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.5)" }}>
              REVIEW ONLY — NO ACCESS GRANTED — EXECUTION GATE LOCKED — NO OAUTH STARTED
            </span>
            {simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(251,191,36,0.4)" }}>
                SIMULATED
              </span>
            )}
            {isDone && !simulated && (
              <span className="ml-auto text-[6px] font-mono shrink-0" style={{ color: "rgba(70,90,140,0.45)" }}>
                {provider}/{model.length > 22 ? model.slice(0, 22) + "…" : model}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Decision controls — only when DONE */}
      {isDone && (
        <div className="rounded p-2.5 space-y-2"
          style={{ background: dm.bg, border: `1px solid ${dm.border}` }}>

          {/* Decision label */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[8px] font-mono font-bold" style={{ color: dm.color }}>
              {dm.label}
            </span>
          </div>

          {/* Decision buttons */}
          <div className="flex items-center gap-1 flex-wrap">
            {decision !== "APPROVED_FOR_PLANNING" && (
              <button
                onClick={() => handleReviewDecision("APPROVED_FOR_PLANNING")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Review for Planning
              </button>
            )}
            {decision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleReviewDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {decision !== "REJECTED" && (
              <button
                onClick={() => handleReviewDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Review
              </button>
            )}
            {decision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleReviewDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>

          {/* Safety strip */}
          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
            REVIEW ONLY — NO ACCESS GRANTED — NO OAUTH STARTED — NO TOOLS CONNECTED — EXECUTION GATE LOCKED
          </div>

          {/* Execution Gate Review — unlocked when tool access review is approved */}
          {decision === "APPROVED_FOR_PLANNING" && (
            <ExecutionGateReviewSection
              blueprint={blueprint}
              previews={previews}
              execBlueprintOutput={execBlueprintOutput}
              taskBoardOutput={taskBoardOutput}
              workerBriefsOutput={workerBriefsOutput}
              toolAccessReviewOutput={output}
              onFeedEntry={onFeedEntry}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Execution Gate Review ────────────────────────────────────────

function buildExecGateReviewContext(
  blueprint:              BusinessConceptBlueprint,
  previews:               BlueprintDeptPreview[],
  execBlueprintOutput:    string,
  taskBoardOutput:        string,
  workerBriefsOutput:     string,
  toolAccessReviewOutput: string,
): { missionDesc: string; extraContext: string } {
  const missionDesc = [
    `EXECUTION GATE REVIEW REQUEST`,
    ``,
    `Business Concept: ${blueprint.conceptName}`,
    `Core Idea: ${blueprint.rawIdea.slice(0, 120)}`,
    `Risk: ${blueprint.riskLevel} | Viability: ${blueprint.viabilityStage.replace(/_/g, " ")}`,
    ``,
    `HUMAN DECISION: Tool Access Review has been APPROVED FOR PLANNING. Perform an Execution Gate Review.`,
    ``,
    `TASK: You are Atlas. Review the complete planning pipeline — concept direction, execution blueprint, draft task board, worker briefs, and tool access review. Produce a formal readiness assessment that determines whether all pre-execution gates are clear.`,
    ``,
    `This is a GATE REVIEW ONLY. No execution is enabled. No workers are activated. No tools are connected. Human sign-off is required before any execution could begin.`,
    ``,
    `Produce a structured gate review with:`,
    `1. GATE REVIEW SUMMARY — one-paragraph overall readiness assessment`,
    `2. PIPELINE APPROVALS STATUS — checklist of all 5 planning stages with APPROVED/PENDING/FAILED`,
    `3. INTEGRATION READINESS — each integration needed, current state, gap to required state`,
    `4. WORKER ACTIVATION STATUS — each assigned worker, executionEnabled state, prerequisites unmet`,
    `5. HUMAN APPROVAL REQUIREMENTS — every item requiring explicit human sign-off`,
    `6. OUTSTANDING RISKS — any unresolved risks from earlier planning stages`,
    `7. BLOCKERS — MUST BE RESOLVED — items that must be fixed before execution can begin`,
    `8. CONDITIONS PRECEDENT TO EXECUTION — the minimum requirements to unlock execution`,
    `9. EXECUTION READINESS SCORE — score 0–100 with reasoning`,
    `10. SECURITY & COMPLIANCE CHECKLIST — data handling, access levels, external side effects`,
    `11. RECOMMENDED FIRST EXECUTION ACTIONS — if/when gate is eventually cleared`,
    `12. ESTIMATED TIME TO EXECUTION READY — realistic estimate given current gaps`,
    `13. FORMAL GATE DECISION — GATE OPEN / GATE CONDITIONALLY OPEN / GATE CLOSED`,
    `14. REASONS FOR GATE DECISION — bullet list`,
    `15. NEXT STEPS — specific human actions required before execution can be considered`,
    ``,
    `End with: "EXECUTION GATE REVIEW — GATE REVIEW ONLY — NO EXECUTION ENABLED — HUMAN SIGN-OFF REQUIRED"`,
  ].join("\n").slice(0, 800);

  const contextLines: string[] = [];

  if (execBlueprintOutput.trim()) {
    contextLines.push("=== APPROVED EXECUTION BLUEPRINT (SUMMARY) ===");
    contextLines.push(execBlueprintOutput.slice(0, 900));
    contextLines.push("---");
  }

  if (taskBoardOutput.trim()) {
    contextLines.push("=== APPROVED DRAFT TASK BOARD (SUMMARY) ===");
    contextLines.push(taskBoardOutput.slice(0, 700));
    contextLines.push("---");
  }

  if (workerBriefsOutput.trim()) {
    contextLines.push("=== APPROVED WORKER BRIEFS (SUMMARY) ===");
    contextLines.push(workerBriefsOutput.slice(0, 700));
    contextLines.push("---");
  }

  if (toolAccessReviewOutput.trim()) {
    contextLines.push("=== APPROVED TOOL ACCESS REVIEW (SUMMARY) ===");
    contextLines.push(toolAccessReviewOutput.slice(0, 900));
    contextLines.push("---");
  }

  contextLines.push("=== INTEGRATION GUARDRAIL MATRIX ===");
  for (const ig of ATLAS_INTEGRATIONS) {
    contextLines.push(
      `[${ig.name}] state:${ig.currentState} level:${ig.currentLevel}/${ig.maxPermittedLevel} planned:${ig.plannedLevel}`,
    );
  }
  contextLines.push("---");

  contextLines.push("=== WORKER ACTIVATION STATUS ===");
  for (const p of previews) {
    const w = WORKER_REGISTRY.find(x => x.id === p.dept.workerId);
    if (!w) continue;
    contextLines.push(`[${w.charter.callSign}] executionEnabled:false requiresApproval:${w.requiresApproval}`);
  }
  contextLines.push("---");

  contextLines.push("=== EXECUTION GATE STATUS ===");
  contextLines.push("executionEnabled: false on all 17 workers — gate LOCKED — no execution may begin");
  contextLines.push("humanApprovalRequired: YES — no execution without explicit human sign-off");

  return {
    missionDesc,
    extraContext: contextLines.join("\n").slice(0, 7000),
  };
}

const EXEC_GATE_REVIEW_DECISION_META: Record<ExecGateReviewDecision, { label: string; color: string; border: string; bg: string }> = {
  NOT_REVIEWED:          { label: "AWAITING GATE REVIEW — EXECUTION LOCKED — NO WORKERS ACTIVATED",             color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  APPROVED_FOR_PLANNING: { label: "GATE REVIEW APPROVED — ALL GATES ASSESSED — EXECUTION STILL LOCKED",         color: "rgba(74,222,128,0.8)",   border: "rgba(74,222,128,0.25)",  bg: "rgba(74,222,128,0.05)"  },
  NEEDS_REVISION:        { label: "GATE REVIEW NEEDS REVISION — RESOLVE BLOCKERS — EXECUTION LOCKED",           color: "rgba(251,191,36,0.7)",   border: "rgba(251,191,36,0.2)",   bg: "rgba(251,191,36,0.04)"  },
  REJECTED:              { label: "GATE REVIEW REJECTED — DO NOT PROCEED — EXECUTION REMAINS LOCKED",           color: "rgba(248,113,113,0.55)", border: "rgba(248,113,113,0.18)", bg: "rgba(50,15,15,0.35)"    },
};

function ExecutionGateReviewSection({
  blueprint,
  previews,
  execBlueprintOutput,
  taskBoardOutput,
  workerBriefsOutput,
  toolAccessReviewOutput,
  onFeedEntry,
}: {
  blueprint:              BusinessConceptBlueprint;
  previews:               BlueprintDeptPreview[];
  execBlueprintOutput:    string;
  taskBoardOutput:        string;
  workerBriefsOutput:     string;
  toolAccessReviewOutput: string;
  onFeedEntry:            (type: string, msg: string) => void;
}) {
  const [status,    setStatus]    = useState<ExecGateReviewStatus>("IDLE");
  const [output,    setOutput]    = useState<string>("");
  const [provider,  setProvider]  = useState("unknown");
  const [model,     setModel]     = useState("unknown");
  const [simulated, setSimulated] = useState(false);
  const [decision,  setDecision]  = useState<ExecGateReviewDecision>("NOT_REVIEWED");
  const abortRef = useRef<AbortController | null>(null);

  const atlasWorker = WORKER_REGISTRY.find(w => w.id === "atlas") ?? WORKER_REGISTRY[0];
  const canGenerate = status === "IDLE";
  const isStreaming = status === "STREAMING";
  const isDone      = status === "DONE";
  const dm          = EXEC_GATE_REVIEW_DECISION_META[decision];

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", `Execution gate review requested for "${blueprint.conceptName}"`);

    const { missionDesc, extraContext } = buildExecGateReviewContext(
      blueprint, previews, execBlueprintOutput, taskBoardOutput, workerBriefsOutput, toolAccessReviewOutput,
    );
    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          missionName:  `Execution Gate Review: ${blueprint.conceptName}`,
          missionDesc,
          extraContext,
          workerName:   atlasWorker.name,
          workerRole:   atlasWorker.role,
          brainPrompt:  buildWorkerBrainPrompt(atlasWorker),
          stream:       true,
        }),
        signal: abort.signal,
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let   buf     = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const ev = JSON.parse(line.slice(6)) as { event: string; data?: string; provider?: string; model?: string; simulated?: boolean };
            if (ev.event === "meta") {
              setProvider(ev.provider ?? "unknown");
              setModel(ev.model ?? "unknown");
              setSimulated(ev.simulated ?? false);
            } else if (ev.event === "chunk" && ev.data) {
              setOutput(prev => prev + ev.data);
            } else if (ev.event === "done") {
              setStatus("DONE");
              onFeedEntry("Atlas", `Execution gate review complete for "${blueprint.conceptName}"`);
            } else if (ev.event === "error") {
              throw new Error(ev.data ?? "Stream error");
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (e: unknown) {
      if ((e as Error)?.name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Execution gate review cancelled.");
      } else {
        setStatus("FAILED");
        onFeedEntry("Atlas", `Gate review error: ${(e as Error)?.message ?? "unknown"}`);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleGateDecision = (d: ExecGateReviewDecision) => {
    setDecision(d);
    const labels: Record<ExecGateReviewDecision, string> = {
      NOT_REVIEWED:          "reset to not reviewed",
      APPROVED_FOR_PLANNING: "gate review approved for planning",
      NEEDS_REVISION:        "gate review marked needs revision",
      REJECTED:              "gate review rejected",
    };
    onFeedEntry("Human", `Execution gate review for "${blueprint.conceptName}" — ${labels[d]}`);
  };

  const accent = "rgba(251,191,36,1)";
  const accentDim = "rgba(251,191,36,0.7)";

  return (
    <div className="mt-2 rounded" style={{
      border:     "1px solid rgba(251,191,36,0.14)",
      background: "rgba(251,191,36,0.02)",
    }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-default"
        style={{ borderBottom: "1px solid rgba(251,191,36,0.1)" }}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-semibold" style={{ color: accentDim }}>
            EXECUTION GATE REVIEW
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            background: "rgba(251,191,36,0.07)",
            border:     "1px solid rgba(251,191,36,0.18)",
            color:      accentDim,
          }}>GATE REVIEW ONLY</span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            background: "rgba(248,113,113,0.07)",
            border:     "1px solid rgba(248,113,113,0.18)",
            color:      "rgba(248,113,113,0.7)",
          }}>NO EXECUTION ENABLED</span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.15)",
            color:      "rgba(248,113,113,0.6)",
          }}>HUMAN SIGN-OFF REQUIRED</span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.15)",
            color:      "rgba(248,113,113,0.6)",
          }}>EXECUTION GATE LOCKED</span>
        </div>
        <span className="text-[6px] font-mono" style={{ color: "rgba(251,191,36,0.3)" }}>
          STEP 5 OF 5 — PLANNING PIPELINE COMPLETE
        </span>
      </div>

      {/* Body */}
      <div className="px-2 py-1.5 space-y-1.5">
        {/* Intro */}
        <div className="text-[7px] font-mono" style={{ color: "rgba(251,191,36,0.5)" }}>
          Final pre-execution readiness check. Assess all planning approvals, integration gaps, worker prerequisites, and human sign-off requirements before any execution could be considered.
        </div>

        {/* Gate checklist — always visible */}
        <div className="rounded p-1.5 space-y-0.5" style={{
          background: "rgba(0,0,0,0.2)",
          border:     "1px solid rgba(251,191,36,0.08)",
        }}>
          <div className="text-[6px] font-mono mb-0.5" style={{ color: "rgba(251,191,36,0.35)" }}>
            PLANNING PIPELINE STATUS
          </div>
          {[
            { label: "Concept Direction",        badge: "APPROVED", color: "rgba(74,222,128,0.7)" },
            { label: "Execution Blueprint",       badge: "APPROVED", color: "rgba(74,222,128,0.7)" },
            { label: "Draft Task Board",          badge: "APPROVED", color: "rgba(74,222,128,0.7)" },
            { label: "Worker Briefs",             badge: "APPROVED", color: "rgba(74,222,128,0.7)" },
            { label: "Tool Access Review",        badge: "APPROVED", color: "rgba(74,222,128,0.7)" },
            { label: "Execution Gate Review",     badge: isDone ? "COMPLETE" : (isStreaming ? "GENERATING…" : "PENDING"), color: isDone ? "rgba(74,222,128,0.7)" : (isStreaming ? accentDim : "rgba(140,140,160,0.4)") },
            { label: "Human Sign-Off",            badge: "LOCKED",   color: "rgba(248,113,113,0.5)" },
            { label: "Worker Runtime Connected",  badge: "LOCKED",   color: "rgba(248,113,113,0.5)" },
            { label: "Execution Enabled",         badge: "LOCKED",   color: "rgba(248,113,113,0.5)" },
          ].map(({ label, badge, color }) => (
            <div key={label} className="flex items-center justify-between">
              <span className="text-[6px] font-mono" style={{ color: "rgba(200,200,220,0.4)" }}>{label}</span>
              <span className="text-[5px] font-mono px-1 rounded" style={{
                color,
                border:     `1px solid ${color.replace("0.7", "0.2").replace("0.5", "0.18").replace("0.4", "0.12")}`,
                background: color.replace("0.7", "0.04").replace("0.5", "0.04").replace("0.4", "0.03"),
              }}>{badge}</span>
            </div>
          ))}
        </div>

        {/* Generate button */}
        {canGenerate && (
          <button
            onClick={handleGenerate}
            className="text-[8px] font-mono py-1 px-3 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(251,191,36,0.07)",
              border:     "1px solid rgba(251,191,36,0.22)",
              color:      accentDim,
            }}>
            Generate Execution Gate Review
          </button>
        )}

        {/* Streaming indicator */}
        {isStreaming && (
          <div className="flex items-center gap-2">
            <div className="flex gap-0.5">
              {[0,1,2].map(i => (
                <div key={i} className="w-1 h-1 rounded-full animate-pulse" style={{
                  background:     accent,
                  animationDelay: `${i * 150}ms`,
                }} />
              ))}
            </div>
            <span className="text-[7px] font-mono" style={{ color: accentDim }}>
              Atlas is reviewing all execution gates…
            </span>
            <button
              onClick={handleCancel}
              className="text-[6px] font-mono px-1 py-0.5 rounded ml-auto opacity-60 hover:opacity-100"
              style={{ color: "rgba(248,113,113,0.7)", border: "1px solid rgba(248,113,113,0.2)" }}>
              Cancel
            </button>
          </div>
        )}

        {/* Output */}
        {(isDone || status === "FAILED" || status === "CANCELLED") && output && (
          <div className="rounded p-1.5" style={{
            background: "rgba(0,0,0,0.25)",
            border:     "1px solid rgba(251,191,36,0.08)",
            maxHeight:  "260px",
            overflowY:  "auto",
          }}>
            <pre className="text-[7px] font-mono whitespace-pre-wrap" style={{ color: "rgba(230,220,180,0.75)" }}>
              {output}
            </pre>
          </div>
        )}

        {/* Output footer */}
        {isDone && output && (
          <div className="text-[6px] font-mono flex items-center gap-2 flex-wrap" style={{ color: "rgba(251,191,36,0.3)" }}>
            <span>GATE REVIEW ONLY</span>
            <span>·</span>
            <span>NO EXECUTION ENABLED</span>
            <span>·</span>
            <span>HUMAN SIGN-OFF REQUIRED</span>
            <span>·</span>
            <span style={{ color: "rgba(200,200,220,0.25)" }}>
              {simulated ? "simulated" : `${provider} · ${model}`}
            </span>
          </div>
        )}

        {/* Status badge */}
        {isDone && (
          <div className="px-1.5 py-0.5 rounded text-[6px] font-mono" style={{
            background: dm.bg,
            border:     `1px solid ${dm.border}`,
            color:      dm.color,
          }}>
            {dm.label}
          </div>
        )}

        {/* Regen */}
        {(isDone || status === "FAILED" || status === "CANCELLED") && (
          <button
            onClick={() => { setStatus("IDLE"); setOutput(""); setDecision("NOT_REVIEWED"); }}
            className="text-[6px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: accentDim, border: "1px solid rgba(251,191,36,0.15)" }}>
            ↺ Regenerate Gate Review
          </button>
        )}

        {/* Decision controls */}
        {isDone && (
          <div className="flex gap-1.5 flex-wrap items-center pt-0.5">
            {decision !== "APPROVED_FOR_PLANNING" && (
              <button
                onClick={() => handleGateDecision("APPROVED_FOR_PLANNING")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(74,222,128,0.07)",
                  border:     "1px solid rgba(74,222,128,0.25)",
                  color:      "rgba(74,222,128,0.85)",
                }}>
                ✓ Approve Gate Review
              </button>
            )}
            {decision !== "NEEDS_REVISION" && (
              <button
                onClick={() => handleGateDecision("NEEDS_REVISION")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.25)",
                  color:      "rgba(251,191,36,0.85)",
                }}>
                ↻ Needs Revision
              </button>
            )}
            {decision !== "REJECTED" && (
              <button
                onClick={() => handleGateDecision("REJECTED")}
                className="text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-80"
                style={{
                  background: "rgba(248,113,113,0.07)",
                  border:     "1px solid rgba(248,113,113,0.22)",
                  color:      "rgba(248,113,113,0.8)",
                }}>
                ✗ Reject Gate Review
              </button>
            )}
            {decision !== "NOT_REVIEWED" && (
              <button
                onClick={() => handleGateDecision("NOT_REVIEWED")}
                className="text-[7px] font-mono px-1 py-0.5 rounded opacity-40 hover:opacity-80 transition-opacity ml-auto"
                style={{
                  color:  "rgba(140,185,255,0.7)",
                  border: "1px solid rgba(80,120,200,0.2)",
                }}>
                CLR
              </button>
            )}
          </div>
        )}

        {/* Safety strip */}
        <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.4)" }}>
          GATE REVIEW ONLY — NO EXECUTION ENABLED — HUMAN SIGN-OFF REQUIRED — EXECUTION GATE LOCKED
        </div>

        {/* Execution Readiness Dashboard — visible when gate review is approved */}
        {decision === "APPROVED_FOR_PLANNING" && (
          <ExecutionReadinessDashboard
            blueprint={blueprint}
            previews={previews}
            execBlueprintOutput={execBlueprintOutput}
            taskBoardOutput={taskBoardOutput}
            workerBriefsOutput={workerBriefsOutput}
            toolAccessReviewOutput={toolAccessReviewOutput}
            gateReviewOutput={output}
            onFeedEntry={onFeedEntry}
          />
        )}
      </div>
    </div>
  );
}

// ── Execution Readiness Dashboard ────────────────────────────────

const SIGN_OFF_STATEMENTS = [
  "I understand this sign-off only closes the planning phase and does not enable execution.",
  "I approve the planning pipeline outputs for this concept.",
  "I understand no workers are currently allowed to act.",
  "I understand no tools or integrations are currently connected.",
  "I understand any future tool access must be reviewed separately.",
  "I understand external actions such as sending messages, payments, file writes, deploys, and deletes remain blocked.",
  "I understand a separate runtime/gate approval step is required before any worker can execute.",
];

const SIGN_OFF_REQUIRED_PHRASE = "I CONFIRM";

const READINESS_PLANNING_PIPELINE = [
  { stage: "Business Concept Blueprint",   status: "APPROVED" },
  { stage: "Concept Direction (Synthesis)", status: "APPROVED" },
  { stage: "Execution Planning Blueprint",  status: "APPROVED" },
  { stage: "Draft Task Board",              status: "APPROVED" },
  { stage: "Worker Briefs",                 status: "APPROVED" },
  { stage: "Tool Access Review",            status: "APPROVED" },
  { stage: "Execution Gate Review",         status: "APPROVED" },
  { stage: "Human Planning Sign-Off",       status: "COMPLETE" },
];

function buildSignOffExportPayload(
  manifest:       HumanSignOffManifest,
  blueprint:      BusinessConceptBlueprint,
  overallScore:   number,
  assignedWorkers: Worker[],
) {
  return {
    generatedAt:      new Date().toISOString(),
    conceptName:      blueprint.conceptName,
    rawIdea:          blueprint.rawIdea.slice(0, 200),
    manifestStatus:   manifest.status,
    completedAt:      manifest.completedAt ?? "",
    signOffCount:     manifest.signOffs.length,
    signOffs:         manifest.signOffs,
    readinessScore:   overallScore,
    readinessStatus:  "NOT READY FOR EXECUTION",
    planningPipeline: READINESS_PLANNING_PIPELINE,
    workers: assignedWorkers.map(w => ({
      id:               w.id,
      callSign:         w.charter.callSign,
      role:             w.role,
      executionEnabled: false,
      requiresApproval: w.requiresApproval,
    })),
    integrations: ATLAS_INTEGRATIONS.map(ig => ({
      name:         ig.name,
      category:     ig.category,
      currentState: ig.currentState,
      currentLevel: ig.currentLevel,
      maxLevel:     ig.maxPermittedLevel,
    })),
    blockedActions: [
      "Worker runtime not connected",
      "No integrations connected (0 / 11 active; 2 permanently blocked)",
      "executionEnabled: false on all 17 workers",
      "External actions locked by Execution Gate",
    ],
    safetyFlags: {
      executionEnabled:       false,
      toolsConnected:         false,
      workerRuntimeConnected: false,
      externalActionsEnabled: false,
      gateStillLocked:        true,
    },
  };
}

function buildReadinessReportText(
  manifest:       HumanSignOffManifest,
  blueprint:      BusinessConceptBlueprint,
  overallScore:   number,
  assignedWorkers: Worker[],
): string {
  const line  = (n: number) => "─".repeat(n);
  const lines: string[] = [];

  lines.push("ATLAS MISSION CONTROL — EXECUTION READINESS REPORT");
  lines.push(line(52));
  lines.push(`Generated:   ${new Date().toLocaleString()}`);
  lines.push(`Atlas URL:   Local — http://localhost:3002`);
  lines.push("");

  lines.push("1. CONCEPT");
  lines.push(line(40));
  lines.push(`Name:        ${blueprint.conceptName}`);
  lines.push(`Raw Idea:    ${blueprint.rawIdea.slice(0, 180)}`);
  lines.push(`Risk Level:  ${blueprint.riskLevel}`);
  lines.push(`Viability:   ${blueprint.viabilityStage.replace(/_/g, " ")}`);
  lines.push("");

  lines.push("2. PLANNING PIPELINE SUMMARY");
  lines.push(line(40));
  for (const s of READINESS_PLANNING_PIPELINE) {
    lines.push(`  [${s.status}]  ${s.stage}`);
  }
  lines.push("");

  lines.push("3. HUMAN SIGN-OFF SUMMARY");
  lines.push(line(40));
  lines.push(`Status:      ${manifest.status}`);
  lines.push(`Completed:   ${manifest.completedAt ? new Date(manifest.completedAt).toLocaleString() : "—"}`);
  lines.push(`Confirmations: ${manifest.signOffs.length} / ${SIGN_OFF_STATEMENTS.length}`);
  lines.push("");
  for (const s of manifest.signOffs) {
    lines.push(`  ✓ [${new Date(s.confirmedAt).toLocaleTimeString()}]  ${s.statement}`);
  }
  lines.push("");

  lines.push("4. WORKER RUNTIME STATUS");
  lines.push(line(40));
  lines.push(`Total Workers Registered:   17`);
  lines.push(`Workers Assigned to Plan:   ${assignedWorkers.length}`);
  lines.push(`executionEnabled:           false (all 17)`);
  lines.push(`Worker Runtime:             NOT CONNECTED`);
  lines.push(`Workers Ready for Exec:     0 / 17`);
  if (assignedWorkers.length > 0) {
    lines.push(`Assigned: ${assignedWorkers.map(w => w.charter.callSign).join(", ")}`);
  }
  lines.push("");

  lines.push("5. TOOL / INTEGRATION STATUS");
  lines.push(line(40));
  lines.push(`Total Integrations:   ${ATLAS_INTEGRATIONS.length}`);
  lines.push(`Active / Connected:   0`);
  lines.push(`Permanently Blocked:  ${ATLAS_INTEGRATIONS.filter(i => i.currentState === "BLOCKED").length}`);
  lines.push(`OAuth Started:        NONE`);
  for (const ig of ATLAS_INTEGRATIONS) {
    lines.push(`  [${ig.currentState}]  ${ig.name} (level ${ig.currentLevel}/${ig.maxPermittedLevel})`);
  }
  lines.push("");

  lines.push("6. EXTERNAL ACTIONS STATUS");
  lines.push(line(40));
  lines.push(`External Actions:   ALL LOCKED`);
  lines.push(`Email / Messaging:  LOCKED`);
  lines.push(`File System:        LOCKED`);
  lines.push(`GitHub Push:        LOCKED`);
  lines.push(`Payments:           BLOCKED`);
  lines.push(`Deployments:        LOCKED`);
  lines.push("");

  lines.push("7. CURRENT BLOCKERS");
  lines.push(line(40));
  lines.push(`  1. Worker runtime not connected`);
  lines.push(`  2. No integrations connected (0/11; 2 permanently blocked)`);
  lines.push(`  3. executionEnabled: false on all 17 workers`);
  lines.push(`  4. External actions locked by Execution Gate`);
  lines.push("");

  lines.push("8. SAFETY FLAGS");
  lines.push(line(40));
  lines.push(`  executionEnabled:        false`);
  lines.push(`  toolsConnected:          false`);
  lines.push(`  workerRuntimeConnected:  false`);
  lines.push(`  externalActionsEnabled:  false`);
  lines.push(`  gateStillLocked:         true`);
  lines.push("");

  lines.push("9. READINESS SCORE");
  lines.push(line(40));
  lines.push(`  Planning Pipeline:   100%`);
  lines.push(`  Human Sign-Off:      100%`);
  lines.push(`  Tools Connected:       0%`);
  lines.push(`  Worker Runtime:        0%`);
  lines.push(`  External Actions:      0%`);
  lines.push(`  executionEnabled:      0%`);
  lines.push(`  OVERALL SCORE:        ${overallScore}%`);
  lines.push("");

  lines.push("10. FINAL STATUS");
  lines.push(line(40));
  lines.push(`  NOT READY FOR EXECUTION`);
  lines.push("");
  lines.push(`  Planning phase is complete and human sign-off is recorded.`);
  lines.push(`  Execution requires: worker runtime, tool connections,`);
  lines.push(`  a separate runtime/gate approval, and explicit human`);
  lines.push(`  authorization — none of which are currently in place.`);
  lines.push("");
  lines.push(line(52));
  lines.push(`ATLAS MISSION CONTROL — LOCAL EXPORT — NO EXECUTION ENABLED`);
  lines.push(line(52));

  return lines.join("\n");
}

function ExecutionReadinessDashboard({
  blueprint,
  previews,
  execBlueprintOutput,
  taskBoardOutput,
  workerBriefsOutput,
  toolAccessReviewOutput,
  gateReviewOutput,
  onFeedEntry,
}: {
  blueprint:              BusinessConceptBlueprint;
  previews:               BlueprintDeptPreview[];
  execBlueprintOutput:    string;
  taskBoardOutput:        string;
  workerBriefsOutput:     string;
  toolAccessReviewOutput: string;
  gateReviewOutput:       string;
  onFeedEntry:            (type: string, msg: string) => void;
}) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (!firedRef.current) {
      firedRef.current = true;
      onFeedEntry("Atlas", `Execution readiness dashboard opened for "${blueprint.conceptName}"`);
    }
  }, [blueprint.conceptName, onFeedEntry]);

  const [signOffManifest,   setSignOffManifest]   = useState<HumanSignOffManifest | null>(null);
  const [showSignOffFlow,   setShowSignOffFlow]    = useState(false);
  const [copyFeedback,      setCopyFeedback]       = useState<Record<string, boolean>>({});
  const [showJsonPreview,   setShowJsonPreview]    = useState(false);
  const [showReportPreview, setShowReportPreview]  = useState(false);

  const [dryRunAuditRecords, setDryRunAuditRecords] = useState<RuntimeDryRunAuditRecord[]>([]);

  const handleNewAuditRecord = useCallback((record: RuntimeDryRunAuditRecord) => {
    setDryRunAuditRecords(prev => [record, ...prev]);
  }, []);

  const handleDecisionUpdate = useCallback((id: string, decision: RuntimeDryRunDecision, decisionAt: string | undefined) => {
    setDryRunAuditRecords(prev => prev.map(r =>
      r.id === id ? { ...r, decision, decisionAt, updatedAt: new Date().toISOString() } : r
    ));
  }, []);

  const signOffComplete = signOffManifest?.status === "COMPLETED";

  const showCopyFeedback = (key: string) => {
    setCopyFeedback(prev => ({ ...prev, [key]: true }));
    setTimeout(() => setCopyFeedback(prev => ({ ...prev, [key]: false })), 1800);
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showCopyFeedback(key);
      onFeedEntry("Human", `${key === "json" ? "Sign-off manifest" : "Readiness report"} copied to clipboard`);
    } catch {
      showCopyFeedback(`${key}-fail`);
    }
  };

  const [archiveSaved, setArchiveSaved] = useState(false);

  const handleDownload = (content: string, filename: string, mimeType: string, feedLabel: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onFeedEntry("Human", `${feedLabel} downloaded`);
  };

  const handleSaveToArchive = (manifest: HumanSignOffManifest) => {
    const record: MissionConceptArchiveRecord = {
      id:                          `archive-${blueprint.id}-${Date.now()}`,
      savedAt:                     new Date().toISOString(),
      conceptName:                 blueprint.conceptName,
      rawIdea:                     blueprint.rawIdea,
      readinessScore:              overallScore,
      readinessStatus:             "NOT READY FOR EXECUTION",
      planningStage:               "SIGNED_OFF",
      blueprintSnapshot:           blueprint,
      departmentDraftsCount:       previews.length,
      synthesisSnapshot:           { output: "(full synthesis — see export)", decision: "APPROVED_DIRECTION" },
      executionBlueprintSnapshot:  { output: execBlueprintOutput.slice(0, 500),    decision: "APPROVED_FOR_PLANNING" },
      taskBoardSnapshot:           { output: taskBoardOutput.slice(0, 500),         decision: "APPROVED_FOR_PLANNING" },
      workerBriefsSnapshot:        { output: workerBriefsOutput.slice(0, 500),      decision: "APPROVED_FOR_PLANNING" },
      toolAccessReviewSnapshot:    { output: toolAccessReviewOutput.slice(0, 500),  decision: "APPROVED_FOR_PLANNING" },
      executionGateReviewSnapshot: { output: gateReviewOutput.slice(0, 500),        decision: "APPROVED_FOR_PLANNING" },
      signOffManifestSnapshot:     manifest,
      safetyFlags: {
        executionEnabled:       false,
        toolsConnected:         false,
        workerRuntimeConnected: false,
        externalActionsEnabled: false,
        gateStillLocked:        true,
      },
    };
    addMissionConceptArchiveRecord(record);
    setArchiveSaved(true);
    onFeedEntry("Human", `Concept archived locally — no execution performed`);
  };

  const assignedWorkers = previews
    .map(p => WORKER_REGISTRY.find(w => w.id === p.dept.workerId))
    .filter((w): w is Worker => !!w);

  const connectedIntegrations    = ATLAS_INTEGRATIONS.filter(i => i.currentState !== "NOT_CONNECTED" && i.currentState !== "BLOCKED");
  const blockedIntegrations      = ATLAS_INTEGRATIONS.filter(i => i.currentState === "BLOCKED");
  const notConnectedIntegrations = ATLAS_INTEGRATIONS.filter(i => i.currentState === "NOT_CONNECTED");

  const PLANNING_STEPS = [
    { label: "Business Concept Blueprint",  status: "APPROVED" },
    { label: "Concept Direction (Synthesis)", status: "APPROVED" },
    { label: "Execution Planning Blueprint", status: "APPROVED" },
    { label: "Draft Task Board",             status: "APPROVED" },
    { label: "Worker Briefs",                status: "APPROVED" },
    { label: "Tool Access Review",           status: "APPROVED" },
    { label: "Execution Gate Review",        status: "APPROVED" },
  ];

  const planningScore    = 100;
  const humanSignOffScore = signOffComplete ? 100 : 0;
  const execScore        = 0;
  const overallScore     = Math.round(planningScore * 0.45 + humanSignOffScore * 0.1 + execScore * 0.45);

  const BLOCKERS = [
    "Worker runtime not connected — no execution environment available",
    "No integrations connected (0 / 11 active; 2 permanently blocked)",
    ...(signOffComplete ? [] : ["Human execution sign-off not yet collected"]),
    "executionEnabled: false on all 17 registered workers",
    "External actions locked by Execution Gate — gate status: LOCKED",
  ];

  const DATA_ACCESS_ROWS = [
    { category: "Local File System",   state: "NOT CONNECTED", risk: "MEDIUM" },
    { category: "Email (Gmail)",        state: "NOT CONNECTED", risk: "HIGH"   },
    { category: "Calendar",             state: "NOT CONNECTED", risk: "LOW"    },
    { category: "Google Drive",         state: "NOT CONNECTED", risk: "MEDIUM" },
    { category: "Google Docs / Sheets", state: "NOT CONNECTED", risk: "MEDIUM" },
    { category: "GitHub",               state: "NOT CONNECTED", risk: "MEDIUM" },
    { category: "CRM",                  state: "NOT CONNECTED", risk: "HIGH"   },
    { category: "Memory Vault",         state: "NOT CONNECTED", risk: "LOW"    },
    { category: "WhatsApp",             state: "BLOCKED",       risk: "CRITICAL"},
    { category: "Stripe",               state: "BLOCKED",       risk: "CRITICAL"},
  ];

  const SIDE_EFFECT_ROWS = [
    { action: "Send email / message",   risk: "HIGH",     gate: "LOCKED" },
    { action: "Write / delete files",   risk: "MEDIUM",   gate: "LOCKED" },
    { action: "Push to GitHub",         risk: "HIGH",     gate: "LOCKED" },
    { action: "Charge / refund payment",risk: "CRITICAL", gate: "BLOCKED" },
    { action: "Post to social media",   risk: "HIGH",     gate: "LOCKED" },
    { action: "CRM data modification",  risk: "HIGH",     gate: "LOCKED" },
    { action: "Calendar event create",  risk: "LOW",      gate: "LOCKED" },
    { action: "WhatsApp message",       risk: "HIGH",     gate: "BLOCKED" },
  ];

  function riskColor(r: string) {
    if (r === "CRITICAL") return "rgba(248,113,113,0.85)";
    if (r === "HIGH")     return "rgba(248,113,113,0.65)";
    if (r === "MEDIUM")   return "rgba(251,191,36,0.7)";
    return "rgba(140,185,100,0.65)";
  }

  function riskBg(r: string) {
    if (r === "CRITICAL") return "rgba(50,10,10,0.4)";
    if (r === "HIGH")     return "rgba(50,15,15,0.3)";
    if (r === "MEDIUM")   return "rgba(40,32,8,0.3)";
    return "rgba(15,35,15,0.3)";
  }

  const sectionHead = (label: string) => (
    <div className="text-[6px] font-mono mb-0.5 mt-1" style={{ color: "rgba(140,160,200,0.45)" }}>
      {label}
    </div>
  );

  return (
    <div className="mt-2 rounded" style={{
      border:     "1px solid rgba(200,220,255,0.1)",
      background: "rgba(10,14,28,0.6)",
    }}>
      {/* Header */}
      <div className="flex items-center justify-between px-2 py-1.5"
        style={{ borderBottom: "1px solid rgba(200,220,255,0.07)" }}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[8px] font-mono font-semibold" style={{ color: "rgba(200,220,255,0.75)" }}>
            EXECUTION READINESS DASHBOARD
          </span>
          {[
            { label: "READINESS ONLY",          color: "rgba(140,185,255,0.65)", bg: "rgba(80,120,200,0.07)", border: "rgba(100,140,220,0.18)" },
            { label: "NO EXECUTION",             color: "rgba(248,113,113,0.65)", bg: "rgba(50,10,10,0.15)",   border: "rgba(248,113,113,0.18)" },
            { label: "HUMAN SIGN-OFF REQUIRED",  color: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.12)",   border: "rgba(248,113,113,0.15)" },
            { label: "WORKERS LOCKED",           color: "rgba(251,191,36,0.6)",   bg: "rgba(40,32,8,0.12)",    border: "rgba(251,191,36,0.18)"  },
            { label: "TOOLS NOT CONNECTED",      color: "rgba(251,191,36,0.55)",  bg: "rgba(40,32,8,0.1)",     border: "rgba(251,191,36,0.15)"  },
          ].map(b => (
            <span key={b.label} className="text-[6px] font-mono px-1 rounded" style={{
              color: b.color, background: b.bg, border: `1px solid ${b.border}`,
            }}>{b.label}</span>
          ))}
        </div>
      </div>

      <div className="px-2 py-1.5 space-y-2">

        {/* ── Overall Status ── */}
        <div className="rounded p-1.5 flex items-center justify-between" style={{
          background: "rgba(50,10,10,0.35)",
          border:     "1px solid rgba(248,113,113,0.2)",
        }}>
          <div>
            <div className="text-[9px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.9)" }}>
              NOT READY FOR EXECUTION
            </div>
            <div className="text-[6px] font-mono mt-0.5" style={{ color: "rgba(200,200,220,0.45)" }}>
              Final readiness view — planning pipeline complete — execution prerequisites not met
            </div>
          </div>
          <div className="text-right">
            <div className="text-[18px] font-mono font-bold" style={{ color: "rgba(251,191,36,0.85)" }}>
              {overallScore}%
            </div>
            <div className="text-[5px] font-mono" style={{ color: "rgba(200,200,220,0.3)" }}>
              OVERALL READINESS
            </div>
          </div>
        </div>

        {/* ── Readiness Score Breakdown ── */}
        <div className="rounded p-1.5 space-y-0.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(140,160,200,0.07)",
        }}>
          {sectionHead("READINESS SCORE BREAKDOWN")}
          {[
            { label: "Planning Pipeline",      score: 100, color: "rgba(74,222,128,0.7)"  },
            { label: "Worker Briefs",           score: 100, color: "rgba(74,222,128,0.7)"  },
            { label: "Tool Access Review",      score: 100, color: "rgba(74,222,128,0.7)"  },
            { label: "Execution Gate Review",   score: 100, color: "rgba(74,222,128,0.7)"  },
            { label: "Tools Connected",         score:   0, color: "rgba(248,113,113,0.65)"},
            { label: "Worker Runtime",          score:   0, color: "rgba(248,113,113,0.65)"},
            { label: "Human Sign-Off",           score:   humanSignOffScore, color: humanSignOffScore === 100 ? "rgba(74,222,128,0.7)" : "rgba(248,113,113,0.65)"},
            { label: "External Actions Enabled",score:   0, color: "rgba(248,113,113,0.65)"},
            { label: "executionEnabled",        score:   0, color: "rgba(248,113,113,0.65)"},
          ].map(row => (
            <div key={row.label} className="flex items-center gap-1.5">
              <span className="text-[6px] font-mono w-36" style={{ color: "rgba(200,210,230,0.45)" }}>
                {row.label}
              </span>
              <div className="flex-1 h-1 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                <div className="h-1 rounded-full" style={{
                  width: `${row.score}%`, background: row.color, opacity: 0.7,
                }} />
              </div>
              <span className="text-[6px] font-mono w-6 text-right" style={{ color: row.color }}>
                {row.score}%
              </span>
            </div>
          ))}
        </div>

        {/* ── Section 1: Planning Pipeline Status ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(74,222,128,0.08)",
        }}>
          {sectionHead("1 · PLANNING PIPELINE STATUS")}
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            {PLANNING_STEPS.map(s => (
              <div key={s.label} className="flex items-center justify-between">
                <span className="text-[6px] font-mono" style={{ color: "rgba(200,220,200,0.45)" }}>{s.label}</span>
                <span className="text-[5px] font-mono px-1 rounded" style={{
                  color: "rgba(74,222,128,0.75)", border: "1px solid rgba(74,222,128,0.18)", background: "rgba(74,222,128,0.04)",
                }}>APPROVED</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Section 2: Worker Runtime Status ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(251,191,36,0.07)",
        }}>
          {sectionHead("2 · WORKER RUNTIME STATUS")}
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1">
            {[
              { label: "Total Workers Registered", value: "17" },
              { label: "executionEnabled",          value: "false (all 17)" },
              { label: "Workers Assigned to Plan",  value: String(assignedWorkers.length) },
              { label: "Worker Runtime",            value: "NOT CONNECTED" },
              { label: "Workers Ready for Exec",    value: "0 / 17" },
              { label: "Requires Human Approval",   value: `${assignedWorkers.filter(w => w.requiresApproval).length} workers` },
            ].map(row => (
              <div key={row.label} className="flex items-center justify-between">
                <span className="text-[6px] font-mono" style={{ color: "rgba(200,210,230,0.4)" }}>{row.label}</span>
                <span className="text-[6px] font-mono" style={{
                  color: row.value.includes("false") || row.value === "NOT CONNECTED" || row.value === "0 / 17"
                    ? "rgba(248,113,113,0.65)" : "rgba(251,191,36,0.7)",
                }}>{row.value}</span>
              </div>
            ))}
          </div>
          {assignedWorkers.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {assignedWorkers.map(w => (
                <span key={w.id} className="text-[5px] font-mono px-1 rounded" style={{
                  color: "rgba(251,191,36,0.5)", border: "1px solid rgba(251,191,36,0.12)", background: "rgba(40,32,8,0.1)",
                }}>
                  {w.charter.callSign} — LOCKED
                </span>
              ))}
            </div>
          )}
        </div>

        {/* ── Section 3: Tool / Integration Status ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(34,211,238,0.07)",
        }}>
          {sectionHead("3 · TOOL / INTEGRATION STATUS")}
          <div className="grid grid-cols-3 gap-x-2 gap-y-0.5 mb-1">
            {[
              { label: "Total Integrations",  value: String(ATLAS_INTEGRATIONS.length) },
              { label: "Active / Connected",   value: `${connectedIntegrations.length} / ${ATLAS_INTEGRATIONS.length}` },
              { label: "Permanently Blocked",  value: String(blockedIntegrations.length) },
              { label: "NOT_CONNECTED",        value: String(notConnectedIntegrations.length) },
              { label: "OAuth Started",        value: "NONE" },
              { label: "Guardrail Level",      value: "0 (all)" },
            ].map(row => (
              <div key={row.label} className="flex items-center justify-between col-span-1">
                <span className="text-[6px] font-mono" style={{ color: "rgba(200,210,230,0.4)" }}>{row.label}</span>
                <span className="text-[6px] font-mono" style={{
                  color: row.value === "NONE" || row.value.startsWith("0") || row.value.includes("0 /")
                    ? "rgba(248,113,113,0.6)" : "rgba(34,211,238,0.6)",
                }}>{row.value}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            {ATLAS_INTEGRATIONS.map(ig => {
              const isBlocked = ig.currentState === "BLOCKED";
              const c = isBlocked ? "rgba(248,113,113,0.55)" : "rgba(248,113,113,0.4)";
              return (
                <div key={ig.name} className="flex items-center justify-between">
                  <span className="text-[6px] font-mono truncate max-w-[80px]" style={{ color: "rgba(200,210,230,0.4)" }}>
                    {ig.name}
                  </span>
                  <span className="text-[5px] font-mono px-0.5 rounded" style={{
                    color: c, border: `1px solid ${c.replace("0.55","0.15").replace("0.4","0.12")}`,
                    background: isBlocked ? "rgba(50,10,10,0.15)" : "rgba(20,20,30,0.2)",
                  }}>
                    {isBlocked ? "BLOCKED" : "NOT CONNECTED"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Section 4: Data / File Access Status ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(160,120,255,0.07)",
        }}>
          {sectionHead("4 · DATA / FILE ACCESS STATUS")}
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            {DATA_ACCESS_ROWS.map(r => (
              <div key={r.category} className="flex items-center justify-between">
                <span className="text-[6px] font-mono truncate max-w-[90px]" style={{ color: "rgba(200,210,230,0.4)" }}>
                  {r.category}
                </span>
                <div className="flex gap-0.5 items-center">
                  <span className="text-[5px] font-mono px-0.5 rounded" style={{
                    color: r.state === "BLOCKED" ? "rgba(248,113,113,0.65)" : "rgba(248,113,113,0.45)",
                    border: `1px solid ${r.state === "BLOCKED" ? "rgba(248,113,113,0.18)" : "rgba(248,113,113,0.12)"}`,
                    background: r.state === "BLOCKED" ? "rgba(50,10,10,0.2)" : "rgba(20,20,30,0.15)",
                  }}>{r.state}</span>
                  <span className="text-[5px] font-mono" style={{ color: riskColor(r.risk) }}>{r.risk}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Section 5: Human Approval Status ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(251,191,36,0.08)",
        }}>
          {sectionHead("5 · HUMAN APPROVAL STATUS")}
          {[
            { label: "Concept Direction Approved",     done: true  },
            { label: "Execution Blueprint Approved",    done: true  },
            { label: "Task Board Approved",             done: true  },
            { label: "Worker Briefs Approved",          done: true  },
            { label: "Tool Access Review Approved",     done: true  },
            { label: "Execution Gate Review Approved",  done: true  },
            { label: "Human Execution Sign-Off",        done: signOffComplete },
            { label: "Worker Activation Authorised",    done: false },
            { label: "Tool Connection Authorised",      done: false },
            { label: "Data Access Authorised",          done: false },
          ].map(row => (
            <div key={row.label} className="flex items-center gap-1.5 py-0.5"
              style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
              <span className="text-[7px]" style={{ color: row.done ? "rgba(74,222,128,0.7)" : "rgba(140,140,160,0.35)" }}>
                {row.done ? "✓" : "○"}
              </span>
              <span className="text-[6px] font-mono" style={{
                color: row.done ? "rgba(200,220,200,0.55)" : "rgba(140,140,160,0.4)",
              }}>{row.label}</span>
              {!row.done && (
                <span className="text-[5px] font-mono ml-auto" style={{ color: "rgba(248,113,113,0.5)" }}>PENDING</span>
              )}
            </div>
          ))}
        </div>

        {/* ── Section 6: External Side Effect Risk ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(248,113,113,0.07)",
        }}>
          {sectionHead("6 · EXTERNAL SIDE EFFECT RISK")}
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
            {SIDE_EFFECT_ROWS.map(r => (
              <div key={r.action} className="flex items-center justify-between">
                <span className="text-[6px] font-mono truncate max-w-[90px]" style={{ color: "rgba(200,210,230,0.4)" }}>
                  {r.action}
                </span>
                <div className="flex gap-0.5 items-center">
                  <span className="text-[5px] font-mono" style={{ color: riskColor(r.risk) }}>{r.risk}</span>
                  <span className="text-[5px] font-mono px-0.5 rounded" style={{
                    color: r.gate === "BLOCKED" ? "rgba(248,113,113,0.7)" : "rgba(248,113,113,0.45)",
                    border: "1px solid rgba(248,113,113,0.12)",
                    background: "rgba(50,10,10,0.15)",
                  }}>{r.gate}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Section 7: Current Blockers ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(50,10,10,0.2)", border: "1px solid rgba(248,113,113,0.1)",
        }}>
          {sectionHead("7 · CURRENT BLOCKERS")}
          <div className="space-y-0.5">
            {BLOCKERS.map((b, i) => (
              <div key={i} className="flex gap-1.5 items-start">
                <span className="text-[6px] font-mono mt-px" style={{ color: "rgba(248,113,113,0.6)" }}>
                  {i + 1}.
                </span>
                <span className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.55)" }}>
                  {b}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Section 8: Human Sign-Off Pack ── */}
        <div className="rounded p-1.5" style={{
          background: signOffComplete ? "rgba(0,12,6,0.35)" : "rgba(0,0,0,0.25)",
          border:     signOffComplete ? "1px solid rgba(74,222,128,0.12)" : "1px solid rgba(200,220,255,0.08)",
        }}>
          <div className="flex items-center justify-between mb-0.5">
            <div className="text-[6px] font-mono" style={{ color: signOffComplete ? "rgba(74,222,128,0.5)" : "rgba(140,160,200,0.45)" }}>
              8 · HUMAN SIGN-OFF PACK{signOffComplete ? " — COMPLETE" : " — PREVIEW ONLY"}
            </div>
            <span className="text-[5px] font-mono px-1 rounded" style={{
              color:      signOffComplete ? "rgba(74,222,128,0.7)"  : "rgba(248,113,113,0.55)",
              border:     signOffComplete ? "1px solid rgba(74,222,128,0.2)" : "1px solid rgba(248,113,113,0.15)",
              background: signOffComplete ? "rgba(74,222,128,0.05)" : "rgba(50,10,10,0.15)",
            }}>{signOffComplete ? "7/7 COMPLETE" : "SIGN-OFF NOT YET COLLECTABLE"}</span>
          </div>

          {signOffComplete && signOffManifest ? (
            /* Completed manifest summary */
            <div className="space-y-0.5">
              <div className="text-[6px] font-mono mb-0.5" style={{ color: "rgba(140,180,140,0.5)" }}>
                Planning phase sign-off recorded. Execution remains locked.
              </div>
              {[
                { label: "Concept",                   value: signOffManifest.conceptName ?? blueprint.conceptName },
                { label: "Completed At",              value: new Date(signOffManifest.completedAt!).toLocaleString() },
                { label: "Confirmations",             value: `${signOffManifest.signOffs.length} / ${SIGN_OFF_STATEMENTS.length}` },
                { label: "executionEnabled",          value: "false" },
                { label: "toolsConnected",            value: "false" },
                { label: "workerRuntimeConnected",    value: "false" },
                { label: "externalActionsEnabled",    value: "false" },
                { label: "gateStillLocked",           value: "true" },
              ].map(row => (
                <div key={row.label} className="flex items-center justify-between">
                  <span className="text-[6px] font-mono" style={{ color: "rgba(200,210,230,0.4)" }}>{row.label}</span>
                  <span className="text-[6px] font-mono" style={{
                    color: row.value === "false" || row.value === "true"
                      ? (row.label === "gateStillLocked" ? "rgba(248,113,113,0.55)" : "rgba(248,113,113,0.5)")
                      : "rgba(74,222,128,0.6)",
                  }}>{row.value}</span>
                </div>
              ))}
              <div className="space-y-0.5 mt-1">
                {signOffManifest.signOffs.map((s, i) => (
                  <div key={i} className="flex gap-1.5 items-start">
                    <span className="text-[6px]" style={{ color: "rgba(74,222,128,0.55)" }}>✓</span>
                    <span className="text-[6px] font-mono" style={{ color: "rgba(140,180,140,0.5)" }}>
                      {s.statement.slice(0, 70)}{s.statement.length > 70 ? "…" : ""}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
                PLANNING PHASE CLOSED — EXECUTION STILL LOCKED — RUNTIME NOT CONNECTED — GATE LOCKED
              </div>
            </div>
          ) : (
            /* Preview pack */
            <>
              <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(200,210,230,0.35)" }}>
                These are the exact confirmations required before any execution can begin.
                {!showSignOffFlow && " Use the button below to begin the Sign-Off Flow."}
              </div>
              <div className="space-y-0.5">
                {SIGN_OFF_STATEMENTS.map((s, i) => (
                  <div key={i} className="flex gap-1.5 items-start opacity-40">
                    <div className="mt-0.5 w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{
                      border: "1px solid rgba(200,220,255,0.2)", background: "rgba(0,0,0,0.2)",
                    }} />
                    <span className="text-[6px] font-mono" style={{ color: "rgba(200,210,230,0.55)" }}>{s}</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.35)" }}>
                PREVIEW ONLY — EXECUTION GATE LOCKED — ALL BOXES DISABLED
              </div>
            </>
          )}
        </div>

        {/* ── Section 9: Next Safe Step ── */}
        <div className="rounded p-1.5" style={{
          background: "rgba(0,0,0,0.2)", border: "1px solid rgba(74,222,128,0.07)",
        }}>
          {sectionHead("9 · NEXT SAFE STEP")}
          <div className="space-y-0.5">
            {(signOffComplete ? [
              "Planning phase sign-off is complete. Execution remains locked.",
              "Next: configure Worker Runtime Sandbox when ready.",
              "Next: connect Read-Only integrations at the approved guardrail levels.",
              "Only after all blockers are resolved will execution become available.",
            ] : [
              "Review this Execution Readiness Dashboard and confirm planning outputs are satisfactory.",
              "Click 'Start Human Sign-Off Flow' below to begin the formal planning closure.",
              "Once sign-off is complete, configure Worker Runtime and connect integrations at the approved guardrail levels.",
              "Only after all blockers are resolved will execution become available — execution remains locked until then.",
            ]).map((step, i) => (
              <div key={i} className="flex gap-1.5 items-start">
                <span className="text-[6px] font-mono mt-px" style={{ color: "rgba(74,222,128,0.45)" }}>→</span>
                <span className="text-[6px] font-mono" style={{ color: "rgba(200,220,200,0.5)" }}>{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Sign-Off Flow Trigger / Completion Banner ── */}
        {!signOffComplete && !showSignOffFlow && (
          <div className="space-y-1">
            <button
              onClick={() => {
                setShowSignOffFlow(true);
                onFeedEntry("Human", `Human sign-off flow started for "${blueprint.conceptName}"`);
              }}
              className="text-[8px] font-mono py-1.5 px-3 rounded transition-all hover:opacity-90"
              style={{
                background: "rgba(74,222,128,0.07)",
                border:     "1px solid rgba(74,222,128,0.25)",
                color:      "rgba(74,222,128,0.85)",
              }}>
              Start Human Sign-Off Flow
            </button>
            <div className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.3)" }}>
              Planning closure only — this does not enable execution
            </div>
          </div>
        )}

        {/* Active sign-off flow */}
        {showSignOffFlow && !signOffComplete && (
          <HumanSignOffFlowPanel
            blueprint={blueprint}
            onComplete={(manifest) => {
              setSignOffManifest(manifest);
              setShowSignOffFlow(false);
            }}
            onCancel={() => setShowSignOffFlow(false)}
            onFeedEntry={onFeedEntry}
          />
        )}

        {/* Completion banner */}
        {signOffComplete && (
          <div className="rounded p-1.5" style={{
            background: "rgba(0,12,6,0.5)",
            border:     "1px solid rgba(74,222,128,0.2)",
          }}>
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="text-[9px] font-mono font-bold" style={{ color: "rgba(74,222,128,0.85)" }}>
                Planning Phase Sign-Off Complete
              </span>
            </div>
            <div className="flex gap-1.5 flex-wrap mb-1">
              {[
                { label: "PLANNING CLOSED",        color: "rgba(74,222,128,0.7)",   bg: "rgba(74,222,128,0.05)",  border: "rgba(74,222,128,0.18)"  },
                { label: "EXECUTION STILL LOCKED", color: "rgba(248,113,113,0.65)", bg: "rgba(50,10,10,0.15)",   border: "rgba(248,113,113,0.18)" },
                { label: "NO TOOLS CONNECTED",     color: "rgba(251,191,36,0.6)",   bg: "rgba(40,32,8,0.1)",     border: "rgba(251,191,36,0.15)"  },
                { label: "RUNTIME NOT CONNECTED",  color: "rgba(251,191,36,0.55)",  bg: "rgba(40,32,8,0.08)",    border: "rgba(251,191,36,0.13)"  },
              ].map(b => (
                <span key={b.label} className="text-[6px] font-mono px-1 rounded" style={{
                  color: b.color, background: b.bg, border: `1px solid ${b.border}`,
                }}>{b.label}</span>
              ))}
            </div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(140,180,140,0.45)" }}>
              7/7 confirmations recorded in local state. Execution gate remains locked. Human sign-off was for planning closure only.
            </div>
            {/* Save to Archive button */}
            {signOffManifest && (
              <div className="flex items-center gap-2 mt-0.5">
                {archiveSaved ? (
                  <span className="text-[7px] font-mono" style={{ color: "rgba(74,222,128,0.7)" }}>
                    ✓ Saved to local archive
                  </span>
                ) : (
                  <button
                    onClick={() => handleSaveToArchive(signOffManifest)}
                    className="text-[7px] font-mono py-0.5 px-2 rounded transition-all hover:opacity-90"
                    style={{
                      background: "rgba(74,222,128,0.06)",
                      border:     "1px solid rgba(74,222,128,0.2)",
                      color:      "rgba(74,222,128,0.75)",
                    }}>
                    Save Concept to Archive
                  </button>
                )}
                <span className="text-[5px] font-mono" style={{ color: "rgba(74,222,128,0.3)" }}>
                  localStorage only — no server write
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── Export Panel (post sign-off) ── */}
        {signOffComplete && signOffManifest && (() => {
          const payload    = buildSignOffExportPayload(signOffManifest, blueprint, overallScore, assignedWorkers);
          const jsonStr    = JSON.stringify(payload, null, 2);
          const reportText = buildReadinessReportText(signOffManifest, blueprint, overallScore, assignedWorkers);
          return (
            <div className="rounded" style={{
              border:     "1px solid rgba(160,120,255,0.14)",
              background: "rgba(15,8,30,0.5)",
            }}>
              {/* Export header */}
              <div className="flex items-center justify-between px-2 py-1.5"
                style={{ borderBottom: "1px solid rgba(160,120,255,0.08)" }}>
                <span className="text-[8px] font-mono font-semibold" style={{ color: "rgba(160,120,255,0.75)" }}>
                  EXPORT SIGN-OFF MANIFEST + READINESS REPORT
                </span>
                <span className="text-[6px] font-mono" style={{ color: "rgba(160,120,255,0.3)" }}>
                  LOCAL ONLY — NO UPLOAD — NO SERVER WRITE
                </span>
              </div>

              <div className="px-2 py-1.5 space-y-2">
                <div className="text-[6px] font-mono" style={{ color: "rgba(180,160,220,0.45)" }}>
                  Export or copy a formal record of the planning sign-off. Local browser only — no external send.
                </div>

                {/* ── Manifest JSON ── */}
                <div className="rounded p-1.5 space-y-1" style={{
                  background: "rgba(0,0,0,0.2)", border: "1px solid rgba(160,120,255,0.08)",
                }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[6px] font-mono" style={{ color: "rgba(160,120,255,0.5)" }}>
                      MANIFEST JSON — atlas-sign-off-manifest.json
                    </span>
                    <button
                      onClick={() => setShowJsonPreview(p => !p)}
                      className="text-[6px] font-mono opacity-50 hover:opacity-90 transition-opacity"
                      style={{ color: "rgba(160,120,255,0.6)" }}>
                      {showJsonPreview ? "▲ Hide" : "▼ Preview"}
                    </button>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    <button
                      onClick={() => handleCopy(jsonStr, "json")}
                      className="text-[7px] font-mono py-1 px-2 rounded transition-all hover:opacity-90"
                      style={{
                        background: "rgba(160,120,255,0.07)",
                        border:     "1px solid rgba(160,120,255,0.22)",
                        color:      copyFeedback["json"] ? "rgba(74,222,128,0.85)" : "rgba(160,120,255,0.8)",
                      }}>
                      {copyFeedback["json"] ? "✓ Copied!" : copyFeedback["json-fail"] ? "Copy failed — select manually" : "Copy Manifest JSON"}
                    </button>
                    <button
                      onClick={() => handleDownload(jsonStr, "atlas-sign-off-manifest.json", "application/json", "Sign-off manifest JSON")}
                      className="text-[7px] font-mono py-1 px-2 rounded transition-all hover:opacity-90"
                      style={{
                        background: "rgba(160,120,255,0.05)",
                        border:     "1px solid rgba(160,120,255,0.15)",
                        color:      "rgba(160,120,255,0.65)",
                      }}>
                      ↓ Download Manifest JSON
                    </button>
                  </div>
                  {showJsonPreview && (
                    <div className="rounded p-1.5 mt-0.5" style={{
                      background: "rgba(0,0,0,0.3)", border: "1px solid rgba(160,120,255,0.06)",
                      maxHeight:  "160px", overflowY: "auto",
                    }}>
                      <pre className="text-[6px] font-mono whitespace-pre-wrap" style={{ color: "rgba(200,180,240,0.6)" }}>
                        {jsonStr.slice(0, 2000)}{jsonStr.length > 2000 ? "\n…(truncated in preview)" : ""}
                      </pre>
                    </div>
                  )}
                </div>

                {/* ── Readiness Report ── */}
                <div className="rounded p-1.5 space-y-1" style={{
                  background: "rgba(0,0,0,0.2)", border: "1px solid rgba(160,120,255,0.08)",
                }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[6px] font-mono" style={{ color: "rgba(160,120,255,0.5)" }}>
                      READINESS REPORT TEXT — atlas-readiness-report.txt
                    </span>
                    <button
                      onClick={() => setShowReportPreview(p => !p)}
                      className="text-[6px] font-mono opacity-50 hover:opacity-90 transition-opacity"
                      style={{ color: "rgba(160,120,255,0.6)" }}>
                      {showReportPreview ? "▲ Hide" : "▼ Preview"}
                    </button>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    <button
                      onClick={() => handleCopy(reportText, "report")}
                      className="text-[7px] font-mono py-1 px-2 rounded transition-all hover:opacity-90"
                      style={{
                        background: "rgba(160,120,255,0.07)",
                        border:     "1px solid rgba(160,120,255,0.22)",
                        color:      copyFeedback["report"] ? "rgba(74,222,128,0.85)" : "rgba(160,120,255,0.8)",
                      }}>
                      {copyFeedback["report"] ? "✓ Copied!" : copyFeedback["report-fail"] ? "Copy failed — select manually" : "Copy Readiness Report"}
                    </button>
                    <button
                      onClick={() => handleDownload(reportText, "atlas-readiness-report.txt", "text/plain", "Readiness report text")}
                      className="text-[7px] font-mono py-1 px-2 rounded transition-all hover:opacity-90"
                      style={{
                        background: "rgba(160,120,255,0.05)",
                        border:     "1px solid rgba(160,120,255,0.15)",
                        color:      "rgba(160,120,255,0.65)",
                      }}>
                      ↓ Download Readiness Report
                    </button>
                  </div>
                  {showReportPreview && (
                    <div className="rounded p-1.5 mt-0.5" style={{
                      background: "rgba(0,0,0,0.3)", border: "1px solid rgba(160,120,255,0.06)",
                      maxHeight:  "160px", overflowY: "auto",
                    }}>
                      <pre className="text-[6px] font-mono whitespace-pre-wrap" style={{ color: "rgba(200,180,240,0.6)" }}>
                        {reportText}
                      </pre>
                    </div>
                  )}
                </div>

                {/* Locked next actions */}
                <div className="space-y-1">
                  <div className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.4)" }}>
                    NEXT ACTIONS — LOCKED — RUNTIME + INTEGRATION CONFIGURATION REQUIRED
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: "Connect Read-Only Integrations — Locked",  color: "rgba(34,211,238,0.5)", bg: "rgba(10,30,35,0.06)", border: "rgba(34,211,238,0.12)"  },
                    ].map(b => (
                      <button key={b.label} disabled
                        className="text-[7px] font-mono py-1 px-2 rounded cursor-not-allowed opacity-25"
                        style={{ background: b.bg, border: `1px solid ${b.border}`, color: b.color }}>
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
                  EXPORT ONLY — LOCAL BROWSER — NO SERVER WRITE — NO UPLOAD — NO EXTERNAL SEND — EXECUTION GATE LOCKED
                </div>
              </div>
            </div>
          );
        })()}

        {/* Runtime Sandbox Shell — visible after sign-off */}
        {signOffComplete && (
          <RuntimeSandboxShellPanel onFeedEntry={onFeedEntry} />
        )}

        {/* Runtime Permissions Schema — visible after sign-off */}
        {signOffComplete && (
          <RuntimePermissionsSchemaPanel onFeedEntry={onFeedEntry} />
        )}

        {/* Runtime Dry-Run Executor Preview — visible after sign-off */}
        {signOffComplete && (
          <RuntimeDryRunExecutorPanel
            onFeedEntry={onFeedEntry}
            blueprint={blueprint}
            workerBriefsOutput={workerBriefsOutput}
            taskBoardOutput={taskBoardOutput}
            toolAccessReviewOutput={toolAccessReviewOutput}
            gateReviewOutput={gateReviewOutput}
            onAuditRecord={handleNewAuditRecord}
            onDecisionUpdate={handleDecisionUpdate}
          />
        )}

        {/* Runtime Dry-Run Audit Log — visible after sign-off */}
        {signOffComplete && (
          <RuntimeDryRunAuditLogPanel
            records={dryRunAuditRecords}
            onFeedEntry={onFeedEntry}
            onClear={() => setDryRunAuditRecords([])}
          />
        )}

        {/* Safety strip */}
        <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.35)" }}>
          READINESS ONLY — NO EXECUTION ENABLED — {signOffComplete ? "PLANNING SIGN-OFF COMPLETE — " : "HUMAN SIGN-OFF REQUIRED — "}ALL WORKERS LOCKED — NO TOOLS CONNECTED — EXECUTION GATE LOCKED
        </div>
      </div>
    </div>
  );
}

// ── Human Sign-Off Flow Panel ────────────────────────────────────

function HumanSignOffFlowPanel({
  blueprint,
  onComplete,
  onCancel,
  onFeedEntry,
}: {
  blueprint:   BusinessConceptBlueprint;
  onComplete:  (manifest: HumanSignOffManifest) => void;
  onCancel:    () => void;
  onFeedEntry: (type: string, msg: string) => void;
}) {
  const [currentStep,    setCurrentStep]    = useState(0);
  const [inputValue,     setInputValue]     = useState("");
  const [confirmations,  setConfirmations]  = useState<SignOffEntry[]>([]);

  const totalSteps  = SIGN_OFF_STATEMENTS.length;
  const statement   = SIGN_OFF_STATEMENTS[currentStep];
  const isLastStep  = currentStep === totalSteps - 1;
  const inputMatches = inputValue.trim().toUpperCase() === SIGN_OFF_REQUIRED_PHRASE;

  const handleContinue = () => {
    if (!inputMatches) return;
    const entry: SignOffEntry = {
      id:              `signoff-${currentStep}`,
      statement,
      requiredPhrase:  SIGN_OFF_REQUIRED_PHRASE,
      confirmedPhrase: inputValue.trim(),
      confirmedAt:     new Date().toISOString(),
    };
    const next = [...confirmations, entry];
    onFeedEntry("Human", `Sign-off step ${currentStep + 1}/${totalSteps} confirmed: "${statement.slice(0, 50)}…"`);

    if (isLastStep) {
      const manifest: HumanSignOffManifest = {
        status:                 "COMPLETED",
        completedAt:            new Date().toISOString(),
        conceptName:            blueprint.conceptName,
        signOffs:               next,
        executionEnabled:       false,
        toolsConnected:         false,
        workerRuntimeConnected: false,
        externalActionsEnabled: false,
        gateStillLocked:        true,
      };
      onFeedEntry("Human", `Human planning sign-off completed for "${blueprint.conceptName}" — execution remains locked`);
      onComplete(manifest);
    } else {
      setConfirmations(next);
      setCurrentStep(s => s + 1);
      setInputValue("");
    }
  };

  const handleBack = () => {
    if (currentStep === 0) return;
    setConfirmations(prev => prev.slice(0, -1));
    setCurrentStep(s => s - 1);
    setInputValue("");
  };

  const handleCancel = () => {
    onFeedEntry("Human", `Human sign-off flow cancelled at step ${currentStep + 1}/${totalSteps}`);
    onCancel();
  };

  return (
    <div className="mt-2 rounded" style={{
      border:     "1px solid rgba(74,222,128,0.15)",
      background: "rgba(0,12,6,0.6)",
    }}>
      {/* Header */}
      <div className="flex items-center justify-between px-2 py-1.5"
        style={{ borderBottom: "1px solid rgba(74,222,128,0.08)" }}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[8px] font-mono font-semibold" style={{ color: "rgba(74,222,128,0.75)" }}>
            HUMAN SIGN-OFF FLOW
          </span>
          {[
            { label: "HUMAN REVIEW",             color: "rgba(74,222,128,0.65)",  bg: "rgba(74,222,128,0.05)",  border: "rgba(74,222,128,0.15)"  },
            { label: "PLANNING SIGN-OFF ONLY",   color: "rgba(140,185,255,0.6)",  bg: "rgba(80,120,200,0.05)", border: "rgba(100,140,220,0.15)"  },
            { label: "NO EXECUTION ENABLED",     color: "rgba(248,113,113,0.6)",  bg: "rgba(50,10,10,0.12)",   border: "rgba(248,113,113,0.15)"  },
            { label: "GATE STILL LOCKED",        color: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.1)",    border: "rgba(248,113,113,0.13)"  },
          ].map(b => (
            <span key={b.label} className="text-[6px] font-mono px-1 rounded" style={{
              color: b.color, background: b.bg, border: `1px solid ${b.border}`,
            }}>{b.label}</span>
          ))}
        </div>
        <span className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.3)" }}>
          {currentStep + 1} / {totalSteps}
        </span>
      </div>

      <div className="px-2 py-2 space-y-2">
        {/* Subtitle */}
        <div className="text-[6px] font-mono" style={{ color: "rgba(140,185,100,0.45)" }}>
          Planning closure only. This does not enable execution.
        </div>

        {/* Progress bar */}
        <div>
          <div className="flex justify-between mb-0.5">
            <span className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.4)" }}>
              Step {currentStep + 1} of {totalSteps}
            </span>
            <span className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.3)" }}>
              {Math.round(((currentStep) / totalSteps) * 100)}% complete
            </span>
          </div>
          <div className="h-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
            <div className="h-0.5 rounded-full transition-all duration-300" style={{
              width:      `${(currentStep / totalSteps) * 100}%`,
              background: "rgba(74,222,128,0.5)",
            }} />
          </div>
          <div className="flex gap-0.5 mt-0.5">
            {SIGN_OFF_STATEMENTS.map((_, i) => (
              <div key={i} className="flex-1 h-1 rounded-sm" style={{
                background: i < currentStep
                  ? "rgba(74,222,128,0.4)"
                  : i === currentStep
                    ? "rgba(74,222,128,0.2)"
                    : "rgba(255,255,255,0.04)",
                border: i === currentStep ? "1px solid rgba(74,222,128,0.3)" : "none",
              }} />
            ))}
          </div>
        </div>

        {/* Statement */}
        <div className="rounded p-2" style={{
          background: "rgba(74,222,128,0.03)",
          border:     "1px solid rgba(74,222,128,0.1)",
        }}>
          <div className="text-[6px] font-mono mb-0.5" style={{ color: "rgba(74,222,128,0.35)" }}>
            STATEMENT {currentStep + 1} OF {totalSteps}
          </div>
          <div className="text-[8px] font-mono" style={{ color: "rgba(220,240,220,0.8)", lineHeight: "1.5" }}>
            {statement}
          </div>
        </div>

        {/* Input */}
        <div>
          <div className="text-[6px] font-mono mb-0.5" style={{ color: "rgba(200,210,230,0.4)" }}>
            Type <span style={{ color: "rgba(74,222,128,0.7)" }}>I CONFIRM</span> to acknowledge this statement
          </div>
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && inputMatches) handleContinue(); }}
            placeholder="Type: I CONFIRM"
            className="w-full text-[8px] font-mono px-2 py-1 rounded outline-none"
            style={{
              background:  inputMatches ? "rgba(74,222,128,0.05)" : "rgba(0,0,0,0.3)",
              border:      inputMatches ? "1px solid rgba(74,222,128,0.3)" : "1px solid rgba(200,220,255,0.1)",
              color:       inputMatches ? "rgba(74,222,128,0.85)" : "rgba(200,220,255,0.6)",
              caretColor:  "rgba(74,222,128,0.7)",
            }}
            autoFocus
          />
          {inputValue.length > 0 && !inputMatches && (
            <div className="text-[5px] font-mono mt-0.5" style={{ color: "rgba(251,191,36,0.5)" }}>
              Must type exactly: I CONFIRM
            </div>
          )}
        </div>

        {/* Completed steps preview */}
        {confirmations.length > 0 && (
          <div className="space-y-0.5">
            <div className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.3)" }}>
              CONFIRMED
            </div>
            {confirmations.map((c, i) => (
              <div key={i} className="flex gap-1.5 items-start">
                <span className="text-[6px]" style={{ color: "rgba(74,222,128,0.55)" }}>✓</span>
                <span className="text-[6px] font-mono" style={{ color: "rgba(140,180,140,0.5)" }}>
                  {c.statement.slice(0, 60)}{c.statement.length > 60 ? "…" : ""}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Action buttons */}
        <div className="flex gap-1.5 items-center flex-wrap">
          <button
            onClick={handleContinue}
            disabled={!inputMatches}
            className="text-[8px] font-mono py-1 px-3 rounded transition-all"
            style={{
              background: inputMatches ? "rgba(74,222,128,0.1)" : "rgba(74,222,128,0.03)",
              border:     inputMatches ? "1px solid rgba(74,222,128,0.3)" : "1px solid rgba(74,222,128,0.1)",
              color:      inputMatches ? "rgba(74,222,128,0.9)" : "rgba(74,222,128,0.25)",
              cursor:     inputMatches ? "pointer" : "not-allowed",
              opacity:    inputMatches ? 1 : 0.6,
            }}>
            {isLastStep ? "Complete Sign-Off" : `Continue →`}
          </button>

          {currentStep > 0 && (
            <button
              onClick={handleBack}
              className="text-[7px] font-mono py-1 px-2 rounded opacity-60 hover:opacity-90 transition-opacity"
              style={{
                background: "rgba(200,220,255,0.04)",
                border:     "1px solid rgba(200,220,255,0.12)",
                color:      "rgba(200,220,255,0.6)",
              }}>
              ← Back
            </button>
          )}

          <button
            onClick={handleCancel}
            className="text-[7px] font-mono py-1 px-2 rounded opacity-50 hover:opacity-80 transition-opacity ml-auto"
            style={{
              background: "rgba(248,113,113,0.04)",
              border:     "1px solid rgba(248,113,113,0.15)",
              color:      "rgba(248,113,113,0.65)",
            }}>
            Cancel Sign-Off Flow
          </button>
        </div>

        {/* Safety strip */}
        <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.35)" }}>
          PLANNING SIGN-OFF ONLY — THIS DOES NOT ENABLE EXECUTION — GATE STILL LOCKED — NO WORKERS ACTIVATED
        </div>
      </div>
    </div>
  );
}

// ── Runtime Dry-Run Audit Log Panel ──────────────────────────────

function RuntimeDryRunAuditLogPanel({
  records,
  onFeedEntry,
  onClear,
}: {
  records:     RuntimeDryRunAuditRecord[];
  onFeedEntry: (type: string, msg: string) => void;
  onClear:     () => void;
}) {
  const [collapsed,    setCollapsed]    = useState(false);
  const [expandedId,   setExpandedId]   = useState<string | null>(null);
  const [copiedId,     setCopiedId]     = useState<string | null>(null);
  const [pendingClear, setPendingClear] = useState(false);

  const approvedCount    = records.filter(r => r.decision === "APPROVED_AS_PREVIEW").length;
  const needsRevCount    = records.filter(r => r.decision === "NEEDS_REVISION").length;
  const rejectedCount    = records.filter(r => r.decision === "REJECTED").length;
  const notReviewedCount = records.filter(r => r.decision === "NOT_REVIEWED").length;

  const handleCopyRecord = async (record: RuntimeDryRunAuditRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(record, null, 2));
      setCopiedId(`rec-${record.id}`);
      setTimeout(() => setCopiedId(null), 1800);
      onFeedEntry("Human", `Runtime dry-run audit record copied: "${record.workerName}"`);
    } catch {
      setCopiedId(`fail-${record.id}`);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleCopyOutput = async (record: RuntimeDryRunAuditRecord) => {
    try {
      await navigator.clipboard.writeText(record.outputPreview);
      setCopiedId(`out-${record.id}`);
      setTimeout(() => setCopiedId(null), 1800);
      onFeedEntry("Human", `Runtime dry-run output copied: "${record.workerName}"`);
    } catch {
      setCopiedId(`fail-out-${record.id}`);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleClear = () => {
    if (pendingClear) {
      onClear();
      setPendingClear(false);
      setExpandedId(null);
      onFeedEntry("Human", "Runtime dry-run audit log cleared");
    } else {
      setPendingClear(true);
    }
  };

  const decisionColor = (d: string) => {
    if (d === "APPROVED_AS_PREVIEW") return "rgba(74,222,128,0.65)";
    if (d === "NEEDS_REVISION")      return "rgba(251,191,36,0.6)";
    if (d === "REJECTED")            return "rgba(248,113,113,0.65)";
    return "rgba(100,120,170,0.45)";
  };

  const decisionLabel = (d: string) => {
    if (d === "APPROVED_AS_PREVIEW") return "APPROVED (PREVIEW)";
    if (d === "NEEDS_REVISION")      return "NEEDS REVISION";
    if (d === "REJECTED")            return "REJECTED";
    return "NOT REVIEWED";
  };

  return (
    <div className="rounded" style={{ border: "1px solid rgba(34,211,238,0.15)", background: "rgba(4,10,18,0.65)" }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(34,211,238,0.08)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-bold tracking-wider" style={{ color: "rgba(34,211,238,0.82)" }}>
            RUNTIME DRY-RUN AUDIT LOG
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(34,211,238,0.5)", border: "1px solid rgba(34,211,238,0.18)", background: "rgba(5,30,35,0.08)",
          }}>SESSION ONLY</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[6px] font-mono" style={{ color: "rgba(15,100,115,0.45)" }}>
            {records.length} record{records.length !== 1 ? "s" : ""}
          </span>
          <span className="text-[6px] font-mono" style={{ color: "rgba(15,100,115,0.35)" }}>{collapsed ? "▼" : "▲"}</span>
        </div>
      </div>

      {!collapsed && (
        <div className="px-2 py-1.5 space-y-2">
          {/* Subtitle + badges */}
          <div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(15,120,140,0.5)" }}>
              Session-local record of simulated outputs. No execution.
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "SESSION ONLY",   color: "rgba(34,211,238,0.55)",  bg: "rgba(5,30,35,0.08)",  border: "rgba(34,211,238,0.18)"  },
                { label: "SIMULATION LOG", color: "rgba(100,170,255,0.5)",  bg: "rgba(15,25,50,0.06)", border: "rgba(100,160,255,0.15)" },
                { label: "NO EXECUTION",   color: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.1)",  border: "rgba(248,113,113,0.18)" },
                { label: "NO TOOLS USED",  color: "rgba(251,191,36,0.5)",   bg: "rgba(40,32,8,0.07)",  border: "rgba(251,191,36,0.15)"  },
              ].map(b => (
                <span key={b.label} className="text-[5px] font-mono px-1 py-px rounded" style={{ color: b.color, background: b.bg, border: `1px solid ${b.border}` }}>
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Summary grid */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            {[
              { label: "Total Records",      value: String(records.length),   color: "rgba(34,211,238,0.7)"  },
              { label: "Not Reviewed",       value: String(notReviewedCount), color: "rgba(100,120,170,0.55)" },
              { label: "Approved (Preview)", value: String(approvedCount),    color: "rgba(74,222,128,0.65)" },
              { label: "Needs Revision",     value: String(needsRevCount),    color: "rgba(251,191,36,0.6)"  },
              { label: "Rejected",           value: String(rejectedCount),    color: "rgba(248,113,113,0.65)" },
            ].map(({ label, value, color }) => (
              <div key={label} className="flex gap-1.5 items-center">
                <span className="text-[6px] font-mono" style={{ color: "rgba(15,90,110,0.5)" }}>{label}:</span>
                <span className="text-[6px] font-mono" style={{ color }}>{value}</span>
              </div>
            ))}
          </div>

          {/* Record cards */}
          {records.length === 0 ? (
            <div className="text-[6px] font-mono py-2 text-center" style={{ color: "rgba(15,90,110,0.35)" }}>
              No dry-run previews recorded this session yet
            </div>
          ) : (
            <div className="space-y-1.5">
              {records.map(r => (
                <div key={r.id} className="rounded" style={{ border: "1px solid rgba(34,211,238,0.1)", background: "rgba(0,0,0,0.2)" }}>
                  {/* Card header */}
                  <div className="flex items-center justify-between px-1.5 py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[7px] font-mono font-semibold truncate max-w-[90px]" style={{ color: "rgba(34,211,238,0.72)" }}>
                        {r.workerName}
                      </span>
                      <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                        color:      decisionColor(r.decision),
                        border:     `1px solid ${decisionColor(r.decision).replace(/[\d.]+\)$/, "0.22)")}`,
                        background: decisionColor(r.decision).replace(/[\d.]+\)$/, "0.05)"),
                      }}>{decisionLabel(r.decision)}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-[5px] font-mono" style={{ color: "rgba(15,90,110,0.4)" }}>
                        {r.simulated ? "simulated" : "real"}
                      </span>
                      <span className="text-[5px] font-mono" style={{ color: "rgba(15,90,110,0.35)" }}>
                        {new Date(r.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                  {/* Task snippet */}
                  {r.taskText && (
                    <div className="px-1.5 pb-0.5">
                      <div className="text-[5px] font-mono" style={{ color: "rgba(15,90,110,0.42)", lineHeight: "1.4" }}>
                        {r.taskText.slice(0, 80)}{r.taskText.length > 80 ? "…" : ""}
                      </div>
                    </div>
                  )}
                  {/* Provider/model */}
                  {(r.provider !== "unknown" || r.model !== "unknown") && (
                    <div className="px-1.5 pb-0.5 flex gap-2">
                      <span className="text-[5px] font-mono" style={{ color: "rgba(10,75,90,0.4)" }}>provider: {r.provider}</span>
                      <span className="text-[5px] font-mono" style={{ color: "rgba(10,75,90,0.4)" }}>model: {r.model}</span>
                    </div>
                  )}
                  {/* Actions */}
                  <div className="flex gap-1 px-1.5 pb-1 flex-wrap">
                    <button
                      onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{ background: "rgba(34,211,238,0.04)", border: "1px solid rgba(34,211,238,0.15)", color: "rgba(34,211,238,0.65)", cursor: "pointer" }}
                    >
                      {expandedId === r.id ? "▲ Close" : "▼ View Output"}
                    </button>
                    <button
                      onClick={() => handleCopyRecord(r)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{
                        background: "rgba(160,120,255,0.04)", border: "1px solid rgba(160,120,255,0.15)",
                        color: copiedId === `rec-${r.id}` ? "rgba(74,222,128,0.8)" : "rgba(160,120,255,0.6)",
                        cursor: "pointer",
                      }}
                    >
                      {copiedId === `rec-${r.id}` ? "✓ Copied!" : "Copy Record JSON"}
                    </button>
                    <button
                      onClick={() => handleCopyOutput(r)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{
                        background: "rgba(100,160,255,0.04)", border: "1px solid rgba(100,160,255,0.15)",
                        color: copiedId === `out-${r.id}` ? "rgba(74,222,128,0.8)" : "rgba(100,160,255,0.55)",
                        cursor: "pointer",
                      }}
                    >
                      {copiedId === `out-${r.id}` ? "✓ Copied!" : "Copy Output Text"}
                    </button>
                  </div>
                  {/* Expanded view */}
                  {expandedId === r.id && (
                    <div className="px-1.5 pb-1.5 space-y-1" style={{ borderTop: "1px solid rgba(34,211,238,0.06)" }}>
                      <div className="text-[5px] font-mono mt-1" style={{ color: "rgba(248,113,113,0.4)" }}>
                        SIMULATION ONLY — NOT EXECUTABLE — NO EXECUTION PERFORMED
                      </div>
                      {r.taskText && (
                        <div>
                          <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(15,90,110,0.4)" }}>TASK</div>
                          <div className="text-[6px] font-mono" style={{ color: "rgba(140,165,210,0.55)", lineHeight: "1.4", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                            {r.taskText}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(15,90,110,0.4)" }}>OUTPUT PREVIEW</div>
                        <div className="text-[6px] font-mono" style={{ color: "rgba(155,180,225,0.6)", lineHeight: "1.5", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                          {r.outputPreview}
                          {r.outputPreview.length >= 800 && "\n…(truncated — use Copy Output Text for full)"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(15,90,110,0.4)" }}>SAFETY FLAGS</div>
                        {[
                          { flag: "executionPerformed",     v: "false" },
                          { flag: "toolsUsed",              v: "false" },
                          { flag: "externalActions",        v: "false" },
                          { flag: "workerRuntimeConnected", v: "false" },
                          { flag: "executionGateLocked",    v: "true"  },
                        ].map(({ flag, v }) => (
                          <div key={flag} className="flex justify-between">
                            <span className="text-[6px] font-mono" style={{ color: "rgba(130,150,195,0.4)" }}>{flag}</span>
                            <span className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.5)" }}>{v}</span>
                          </div>
                        ))}
                      </div>
                      {r.decisionAt && (
                        <div className="text-[5px] font-mono" style={{ color: "rgba(10,75,90,0.4)" }}>
                          Decision recorded: {new Date(r.decisionAt).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Clear button */}
          <div className="flex gap-1.5">
            {!pendingClear ? (
              <button
                onClick={() => setPendingClear(true)}
                className="flex-1 px-2 py-1 rounded text-[7px] font-mono transition-all hover:opacity-90"
                style={{ background: "rgba(50,10,10,0.1)", border: "1px solid rgba(248,113,113,0.15)", color: "rgba(248,113,113,0.5)", cursor: "pointer" }}
              >
                Clear Session Audit Log
              </button>
            ) : (
              <>
                <button
                  onClick={handleClear}
                  className="flex-1 px-2 py-1 rounded text-[7px] font-mono transition-all hover:opacity-90"
                  style={{ background: "rgba(80,20,10,0.2)", border: "1px solid rgba(248,113,113,0.35)", color: "rgba(248,113,113,0.85)", cursor: "pointer" }}
                >
                  Confirm Clear Audit Log
                </button>
                <button
                  onClick={() => setPendingClear(false)}
                  className="px-2 py-1 rounded text-[7px] font-mono opacity-60 hover:opacity-90 transition-opacity"
                  style={{ color: "rgba(130,160,210,0.5)", border: "1px solid rgba(100,140,200,0.12)", cursor: "pointer" }}
                >
                  Cancel
                </button>
              </>
            )}
          </div>

          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
            SESSION ONLY — NOT PERSISTED — NO DB WRITE — SIMULATION LOG — NO EXECUTION RECORDED
          </div>
        </div>
      )}
    </div>
  );
}

// ── Runtime Dry-Run Context Builder ──────────────────────────────

function buildRuntimeDryRunContext({
  selectedWorker,
  taskText,
  blueprint,
  workerBriefsOutput,
  taskBoardOutput,
  toolAccessReviewOutput,
  gateReviewOutput,
}: {
  selectedWorker:        Worker;
  taskText:              string;
  blueprint:             BusinessConceptBlueprint;
  workerBriefsOutput:    string;
  taskBoardOutput:       string;
  toolAccessReviewOutput:string;
  gateReviewOutput:      string;
}): { missionDesc: string; extraContext: string } {
  const missionDesc = `Concept: ${blueprint.conceptName}`.slice(0, 800);

  const parts: string[] = [
    "=== DRY-RUN SIMULATION CONSTRAINTS ===",
    "This is a SIMULATION ONLY. You are not executing any task.",
    "Do not claim you executed anything. Do not use tools. Do not browse the web.",
    "Do not send messages. Do not write files. Do not make API calls.",
    "Produce what the worker WOULD draft if execution were enabled.",
    "Structure your response with these exact numbered sections:",
    "1. Simulated Worker",
    "2. Simulated Task",
    "3. Draft Output",
    "4. Assumptions",
    "5. Inputs Missing",
    "6. Tools That Would Be Needed Later",
    "7. Risks / Watchouts",
    "8. Human Review Needed",
    "9. What Was NOT Done",
    "10. Safety Note — confirm: no execution, no tools used, no external actions, worker remains locked",
    "",
    "=== SELECTED TASK / BRIEF ===",
    taskText.slice(0, 1000),
    "",
    `=== WORKER CHARTER ===`,
    `Role: ${selectedWorker.role} | Division: ${selectedWorker.division}`,
    `Skills: ${selectedWorker.skills.slice(0, 5).join(", ")}`,
    `Allowed outputs: ${selectedWorker.outputs.join(", ")}`,
    `Restrictions: ${selectedWorker.restrictions.join(", ")}`,
    `Requires approval: ${selectedWorker.requiresApproval}`,
    `Execution enabled: false`,
  ];

  if (taskBoardOutput) {
    parts.push("", "=== TASK BOARD CONTEXT ===", taskBoardOutput.slice(0, 1000));
  }
  if (workerBriefsOutput) {
    parts.push("", "=== WORKER BRIEFS CONTEXT ===", workerBriefsOutput.slice(0, 1000));
  }
  if (toolAccessReviewOutput) {
    parts.push("", "=== TOOL ACCESS CONSTRAINTS ===", toolAccessReviewOutput.slice(0, 500));
  }
  if (gateReviewOutput) {
    parts.push("", "=== EXECUTION GATE CONSTRAINTS ===", gateReviewOutput.slice(0, 500));
  }

  return { missionDesc, extraContext: parts.join("\n").slice(0, 7000) };
}

// ── Runtime Dry-Run Executor Panel ───────────────────────────────

function RuntimeDryRunExecutorPanel({
  onFeedEntry,
  blueprint,
  workerBriefsOutput,
  taskBoardOutput,
  toolAccessReviewOutput,
  gateReviewOutput,
  onAuditRecord,
  onDecisionUpdate,
}: {
  onFeedEntry:            (type: string, msg: string) => void;
  blueprint:              BusinessConceptBlueprint;
  workerBriefsOutput:     string;
  taskBoardOutput:        string;
  toolAccessReviewOutput: string;
  gateReviewOutput:       string;
  onAuditRecord:          (record: RuntimeDryRunAuditRecord) => void;
  onDecisionUpdate:       (id: string, decision: RuntimeDryRunDecision, decisionAt: string | undefined) => void;
}) {
  const [collapsed,        setCollapsed]        = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
  const [taskText,         setTaskText]         = useState<string>("");
  const [status,           setStatus]           = useState<RuntimeDryRunStatus>("IDLE");
  const [output,           setOutput]           = useState<string>("");
  const [decision,         setDecision]         = useState<RuntimeDryRunDecision>("NOT_REVIEWED");
  const [provider,         setProvider]         = useState<string>("unknown");
  const [model,            setModel]            = useState<string>("unknown");
  const [simulated,        setSimulated]        = useState<boolean>(true);
  const abortRef    = useRef<AbortController | null>(null);
  const runIdRef    = useRef<string>("");
  const auditedRef  = useRef<boolean>(false);

  const selectedWorker = selectedWorkerId
    ? (WORKER_REGISTRY.find(w => w.id === selectedWorkerId) ?? null)
    : null;

  const canGenerate = selectedWorker !== null && taskText.trim().length > 0 && status !== "STREAMING";

  const handleGenerate = async () => {
    if (!canGenerate || !selectedWorker) return;

    runIdRef.current   = crypto.randomUUID();
    auditedRef.current = false;
    abortRef.current   = new AbortController();
    setStatus("STREAMING");
    setOutput("");
    setDecision("NOT_REVIEWED");
    onFeedEntry("Atlas", "Runtime dry-run preview requested — simulation only, no execution");

    const { missionDesc, extraContext } = buildRuntimeDryRunContext({
      selectedWorker, taskText, blueprint,
      workerBriefsOutput, taskBoardOutput, toolAccessReviewOutput, gateReviewOutput,
    });

    try {
      const res = await fetch("/api/atlas/worker-preview", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          missionName: blueprint.conceptName,
          missionDesc,
          workerName:  selectedWorker.name,
          workerRole:  selectedWorker.role,
          brainPrompt: selectedWorker.brainPromptSummary,
          extraContext,
          stream:      true,
        }),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer         = "";
      let currentEvent   = "";
      let accumulated    = "";
      let finalProvider  = "unknown";
      let finalModel     = "unknown";
      let finalSimulated = true;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (line.startsWith("event: ")) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith("data: ")) {
            const data = line.slice(6).trim();
            if (!data) continue;
            try {
              const json = JSON.parse(data);
              if (currentEvent === "meta") {
                finalProvider  = String(json.provider ?? "unknown");
                finalModel     = String(json.model ?? "unknown");
                finalSimulated = json.simulated !== false;
                setProvider(finalProvider);
                setModel(finalModel);
                setSimulated(finalSimulated);
              } else if (currentEvent === "chunk") {
                accumulated += String(json.text ?? "");
                setOutput(accumulated);
              } else if (currentEvent === "done") {
                if (typeof json.finalText === "string") accumulated = json.finalText;
                setOutput(accumulated);
                setStatus("DONE");
              } else if (currentEvent === "error") {
                throw new Error(String(json.message ?? "Stream error"));
              }
            } catch (e) {
              if ((e as Error).message?.includes("Stream error")) throw e;
            }
          } else if (line === "") {
            currentEvent = "";
          }
        }
      }
      reader.releaseLock();
      setStatus(prev => prev === "STREAMING" ? "DONE" : prev);

      // Create audit record once per run
      if (!auditedRef.current && runIdRef.current && accumulated) {
        auditedRef.current = true;
        const rec: RuntimeDryRunAuditRecord = {
          id:            runIdRef.current,
          createdAt:     new Date().toISOString(),
          updatedAt:     new Date().toISOString(),
          conceptName:   blueprint.conceptName,
          workerId:      selectedWorker.id,
          workerName:    selectedWorker.name,
          taskText:      taskText.slice(0, 400),
          outputPreview: accumulated.slice(0, 800),
          provider:      finalProvider,
          model:         finalModel,
          simulated:     finalSimulated,
          decision:      "NOT_REVIEWED",
          safetyFlags: {
            executionPerformed: false, toolsUsed: false, externalActions: false,
            workerRuntimeConnected: false, executionGateLocked: true,
          },
        };
        onAuditRecord(rec);
        onFeedEntry("Atlas", "Runtime dry-run audit record created");
      }

      onFeedEntry("Atlas", "Runtime dry-run preview generated — no execution performed");
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setStatus("CANCELLED");
        onFeedEntry("Atlas", "Runtime dry-run preview cancelled");
      } else {
        setStatus("FAILED");
        onFeedEntry("Atlas", `Runtime dry-run preview failed — no execution performed`);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setStatus("IDLE");
    setOutput("");
    setDecision("NOT_REVIEWED");
    setProvider("unknown");
    setModel("unknown");
    runIdRef.current   = "";
    auditedRef.current = false;
  };

  const handleDecision = (d: RuntimeDryRunDecision) => {
    setDecision(d);
    const decisionAt = d !== "NOT_REVIEWED" ? new Date().toISOString() : undefined;
    if (runIdRef.current) {
      onDecisionUpdate(runIdRef.current, d, decisionAt);
    }
    const msgs: Record<RuntimeDryRunDecision, string> = {
      NOT_REVIEWED:        "Runtime dry-run preview decision cleared",
      APPROVED_AS_PREVIEW: "Runtime dry-run preview approved as preview only — not executable",
      NEEDS_REVISION:      "Runtime dry-run preview marked needs revision",
      REJECTED:            "Runtime dry-run preview rejected",
    };
    onFeedEntry("Human", msgs[d]);
  };

  const decisionColor = (d: RuntimeDryRunDecision) => {
    if (d === "APPROVED_AS_PREVIEW") return "rgba(74,222,128,0.7)";
    if (d === "NEEDS_REVISION")      return "rgba(251,191,36,0.65)";
    if (d === "REJECTED")            return "rgba(248,113,113,0.7)";
    return "rgba(120,140,180,0.5)";
  };

  return (
    <div className="rounded" style={{
      border:     "1px solid rgba(100,160,255,0.18)",
      background: "rgba(6,8,20,0.65)",
    }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(100,160,255,0.1)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-bold tracking-wider" style={{ color: "rgba(120,175,255,0.88)" }}>
            RUNTIME DRY-RUN EXECUTOR PREVIEW
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(100,170,255,0.55)", border: "1px solid rgba(100,160,255,0.2)", background: "rgba(15,25,50,0.1)",
          }}>SIMULATION ONLY</span>
        </div>
        <span className="text-[6px] font-mono" style={{ color: "rgba(50,70,120,0.4)" }}>
          {collapsed ? "▼" : "▲"}
        </span>
      </div>

      {!collapsed && (
        <div className="px-2 py-1.5 space-y-2">
          {/* Subtitle + badges */}
          <div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(90,120,180,0.5)" }}>
              Simulated worker output only. No task executed. No tools called.
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "SIMULATION ONLY",   color: "rgba(100,170,255,0.6)",  bg: "rgba(15,25,50,0.1)",  border: "rgba(100,160,255,0.2)"  },
                { label: "NO EXECUTION",       color: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.1)",  border: "rgba(248,113,113,0.18)" },
                { label: "NO TOOLS",           color: "rgba(251,191,36,0.5)",   bg: "rgba(40,32,8,0.08)",  border: "rgba(251,191,36,0.15)"  },
                { label: "WORKERS LOCKED",     color: "rgba(248,113,113,0.5)",  bg: "rgba(50,10,10,0.08)", border: "rgba(248,113,113,0.15)" },
                { label: "OUTPUT PREVIEW",     color: "rgba(160,120,255,0.5)",  bg: "rgba(30,15,50,0.06)", border: "rgba(160,120,255,0.15)" },
              ].map(b => (
                <span key={b.label} className="text-[5px] font-mono px-1 py-px rounded" style={{ color: b.color, background: b.bg, border: `1px solid ${b.border}` }}>
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Worker selector */}
          <div className="space-y-1">
            <div className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.5)" }}>SELECT WORKER</div>
            <select
              value={selectedWorkerId}
              onChange={e => setSelectedWorkerId(e.target.value)}
              className="w-full text-[7px] font-mono px-1.5 py-1 rounded outline-none"
              style={{
                background: "rgba(0,0,0,0.3)",
                border:     "1px solid rgba(100,140,200,0.2)",
                color:      selectedWorkerId ? "rgba(180,200,240,0.8)" : "rgba(80,100,150,0.5)",
              }}
            >
              <option value="">— select worker —</option>
              {WORKER_REGISTRY.map(w => (
                <option key={w.id} value={w.id}>{w.name} ({w.role})</option>
              ))}
            </select>
            {selectedWorker && (
              <div className="text-[5px] font-mono" style={{ color: "rgba(70,90,140,0.45)" }}>
                {selectedWorker.skills.slice(0, 3).join(", ")} · execution: disabled
              </div>
            )}
          </div>

          {/* Task textarea */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <div className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.5)" }}>TASK / BRIEF TO SIMULATE</div>
              {workerBriefsOutput && !taskText && (
                <button
                  onClick={() => setTaskText(workerBriefsOutput.slice(0, 600))}
                  className="text-[5px] font-mono hover:opacity-80 transition-opacity"
                  style={{ color: "rgba(100,140,220,0.5)", border: "none", background: "none", cursor: "pointer", padding: 0 }}
                >
                  Prefill from Worker Briefs ▼
                </button>
              )}
            </div>
            <textarea
              value={taskText}
              onChange={e => setTaskText(e.target.value)}
              placeholder="Describe the task or paste from worker briefs / task board…"
              rows={4}
              className="w-full text-[7px] font-mono px-1.5 py-1 rounded outline-none resize-none"
              style={{
                background: "rgba(0,0,0,0.22)",
                border:     "1px solid rgba(100,140,200,0.16)",
                color:      "rgba(170,190,230,0.75)",
                lineHeight: "1.5",
              }}
            />
            <div className="text-[5px] font-mono" style={{ color: "rgba(50,70,110,0.4)" }}>
              {taskText.length} chars
            </div>
          </div>

          {/* Generate / Cancel / Clear */}
          <div className="flex gap-1.5">
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="flex-1 py-1.5 rounded text-[7px] font-mono transition-all disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90"
              style={{
                background: "rgba(100,160,255,0.08)",
                border:     "1px solid rgba(100,160,255,0.25)",
                color:      "rgba(140,190,255,0.85)",
                cursor:     canGenerate ? "pointer" : "not-allowed",
              }}
            >
              {status === "STREAMING" ? "Simulating dry-run output…" : "Preview Dry-Run Output"}
            </button>
            {status === "STREAMING" && (
              <button
                onClick={handleCancel}
                className="px-2 py-1.5 rounded text-[7px] font-mono hover:opacity-90 transition-opacity"
                style={{
                  background: "rgba(248,113,113,0.06)", border: "1px solid rgba(248,113,113,0.2)",
                  color: "rgba(248,113,113,0.7)", cursor: "pointer",
                }}
              >
                Cancel
              </button>
            )}
            {(status === "DONE" || status === "CANCELLED" || status === "FAILED") && (
              <button
                onClick={handleClear}
                className="px-2 py-1.5 rounded text-[7px] font-mono hover:opacity-90 transition-opacity"
                style={{
                  background: "rgba(100,140,200,0.05)", border: "1px solid rgba(100,140,200,0.15)",
                  color: "rgba(130,160,210,0.6)", cursor: "pointer",
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Output area */}
          {(status === "STREAMING" || status === "DONE" || status === "FAILED" || status === "CANCELLED") && (
            <div className="rounded" style={{ border: "1px solid rgba(100,140,200,0.1)", background: "rgba(0,0,0,0.22)" }}>
              <div className="flex items-center justify-between px-1.5 py-1" style={{ borderBottom: "1px solid rgba(100,140,200,0.06)" }}>
                <span className="text-[6px] font-mono" style={{ color: "rgba(90,115,175,0.5)" }}>
                  SIMULATED OUTPUT — NOT EXECUTABLE
                </span>
                <div className="flex gap-1.5">
                  {status === "STREAMING" && <span className="text-[5px] font-mono" style={{ color: "rgba(100,170,255,0.55)" }}>● streaming…</span>}
                  {status === "DONE"      && <span className="text-[5px] font-mono" style={{ color: "rgba(74,222,128,0.55)" }}>✓ done</span>}
                  {status === "FAILED"    && <span className="text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.6)" }}>✗ failed</span>}
                  {status === "CANCELLED" && <span className="text-[5px] font-mono" style={{ color: "rgba(251,191,36,0.5)" }}>cancelled</span>}
                </div>
              </div>
              <div className="px-1.5 py-1.5" style={{ maxHeight: "360px", overflowY: "auto" }}>
                <pre className="text-[6px] font-mono whitespace-pre-wrap" style={{ color: "rgba(175,195,235,0.7)", lineHeight: "1.55" }}>
                  {output || (status === "STREAMING" ? "" : status === "FAILED" ? "Generation failed — please retry." : "Cancelled.")}
                </pre>
                {status === "STREAMING" && <span className="text-[8px]" style={{ color: "rgba(100,170,255,0.6)" }}>▌</span>}
              </div>
              {(status === "DONE" || status === "STREAMING") && (
                <div className="flex flex-wrap gap-3 px-1.5 py-0.5" style={{ borderTop: "1px solid rgba(100,140,200,0.06)" }}>
                  <span className="text-[5px] font-mono" style={{ color: "rgba(50,70,110,0.4)" }}>provider: {provider}</span>
                  <span className="text-[5px] font-mono" style={{ color: "rgba(50,70,110,0.4)" }}>model: {model}</span>
                  <span className="text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.35)" }}>
                    simulated: {String(simulated)} · execution: false · tools: false
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Review controls */}
          {status === "DONE" && output && (
            <div className="space-y-1">
              <div className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.5)" }}>PREVIEW REVIEW</div>
              <div className="flex gap-1 flex-wrap">
                {(["APPROVED_AS_PREVIEW", "NEEDS_REVISION", "REJECTED", "NOT_REVIEWED"] as RuntimeDryRunDecision[]).map(d => {
                  const labels: Record<RuntimeDryRunDecision, string> = {
                    APPROVED_AS_PREVIEW: "Approve as Preview",
                    NEEDS_REVISION:      "Needs Revision",
                    REJECTED:            "Reject Preview",
                    NOT_REVIEWED:        "Clear Decision",
                  };
                  const isActive = decision === d;
                  const c = decisionColor(d);
                  return (
                    <button
                      key={d}
                      onClick={() => handleDecision(d)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{
                        color:      c,
                        border:     `1px solid ${c.replace(/[\d.]+\)$/, isActive ? "0.4)" : "0.2)")}`,
                        background: c.replace(/[\d.]+\)$/, isActive ? "0.1)" : "0.04)"),
                        fontWeight: isActive ? "bold" : "normal",
                        cursor:     "pointer",
                      }}
                    >
                      {labels[d]}
                    </button>
                  );
                })}
              </div>
              {decision === "APPROVED_AS_PREVIEW" && (
                <div className="text-[6px] font-mono px-1.5 py-1 rounded" style={{
                  color: "rgba(74,222,128,0.65)", background: "rgba(10,40,20,0.2)", border: "1px solid rgba(74,222,128,0.15)",
                }}>
                  ✓ Approved as preview only — not executable. Workers remain locked. Execution Gate still closed.
                </div>
              )}
            </div>
          )}

          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
            SIMULATION ONLY — AI-GENERATED DRAFT — NO TASK EXECUTED — NO TOOLS USED — NO EXTERNAL ACTIONS — WORKERS REMAIN LOCKED
          </div>
        </div>
      )}
    </div>
  );
}

// ── Command Center Dashboard ──────────────────────────────────────

type PipelineStepStatus = "READY" | "ACTIVE" | "COMPLETE" | "LOCKED" | "DESIGN" | "FUTURE";

interface PipelineStepDef {
  id:       string;
  num:      number;
  label:    string;
  desc:     string;
  location: string;
  action:   string;
}

const PIPELINE_STEP_DEFS: PipelineStepDef[] = [
  { id: "idea-intake",     num: 1,  label: "Idea Intake",           desc: "Type a business idea to begin",                      location: "Right panel → Business Idea Intake",         action: "Type your idea below in the Intake panel" },
  { id: "blueprint",       num: 2,  label: "Business Blueprint",    desc: "Atlas generates a structured concept plan",           location: "Business Idea Intake → Blueprint",           action: "Click 'Generate Blueprint' in the Intake panel" },
  { id: "dept-analysis",   num: 3,  label: "Department Analysis",   desc: "Each department reviews and dry-runs the concept",   location: "Blueprint → Department Dry-Run Sequence",    action: "Run department dry-runs after blueprint" },
  { id: "synthesis",       num: 4,  label: "Atlas Synthesis",       desc: "Atlas produces a go/no-go direction report",         location: "After department dry-runs → Synthesis",      action: "Generate synthesis after all departments pass" },
  { id: "exec-blueprint",  num: 5,  label: "Execution Blueprint",   desc: "AI creates an execution-ready planning blueprint",   location: "Synthesis flow → Execution Blueprint",       action: "Approve synthesis to unlock" },
  { id: "task-board",      num: 6,  label: "Draft Task Board",      desc: "Tasks broken down and assigned to workers",          location: "Execution Blueprint → Task Board",           action: "Generate task board after execution blueprint" },
  { id: "worker-briefs",   num: 7,  label: "Worker Briefs",         desc: "Detailed briefing generated for each worker",        location: "Task Board → Worker Briefs",                 action: "Generate worker briefs after task board" },
  { id: "tool-access",     num: 8,  label: "Tool Access Review",    desc: "What tools each worker would need to act",           location: "Worker Briefs → Tool Access Review",         action: "Generate tool access review after worker briefs" },
  { id: "gate-review",     num: 9,  label: "Execution Gate Review", desc: "Final AI assessment: are we ready to execute?",      location: "Tool Access Review → Gate Review",           action: "Generate gate review after tool access" },
  { id: "sign-off",        num: 10, label: "Human Sign-Off",        desc: "7-confirmation closure — you approve the plan",      location: "Gate Review → Human Sign-Off (after approval)", action: "Approve gate review to unlock sign-off" },
  { id: "runtime-sandbox", num: 11, label: "Runtime Sandbox",       desc: "Architecture design for future execution layer",     location: "After Human Sign-Off → Runtime Sandbox",     action: "Visible after sign-off is complete" },
  { id: "permissions",     num: 12, label: "Permissions Schema",    desc: "19 permission rules defined — all currently blocked", location: "After Runtime Sandbox → Permissions",        action: "Visible after sign-off" },
  { id: "dry-run-preview", num: 13, label: "Dry-Run Preview",       desc: "AI simulates what a worker would do — not real",    location: "After Runtime Sandbox → Dry-Run Preview",    action: "Select a worker and task, then generate" },
  { id: "audit-log",       num: 14, label: "Audit Log",             desc: "Records all dry-run previews and review decisions",  location: "After Dry-Run Preview → Audit Log",          action: "Populated automatically after dry-runs" },
  { id: "archive",         num: 15, label: "Concept Archive",       desc: "Saved snapshots of completed planning runs",         location: "Right panel → Saved Concepts (bottom)",      action: "Archive after sign-off — read-only record" },
];

function CommandCenterDashboard({
  missions,
  activeDryRunBlueprint,
  pipelineMissions,
  archiveRecordCount,
  demoMode,
  onFeedEntry,
}: {
  missions:              Mission[];
  activeDryRunBlueprint: BusinessConceptBlueprint | null;
  pipelineMissions:      DbMission[] | null;
  archiveRecordCount:    number;
  demoMode:              boolean;
  onFeedEntry:           (type: string, msg: string) => void;
}) {
  const [collapsed,       setCollapsed]       = useState(false);
  const [showExampleFlow, setShowExampleFlow] = useState(false);
  const [expandedStep,    setExpandedStep]    = useState<string | null>(null);
  const [showStatus,      setShowStatus]      = useState(false);
  const firedFeedRef = useRef(false);

  useEffect(() => {
    if (!firedFeedRef.current) {
      firedFeedRef.current = true;
      onFeedEntry("Atlas", "AI Work Factory Command Center viewed");
    }
  }, [onFeedEntry]);

  const hasIdea      = missions.length > 0 || activeDryRunBlueprint !== null;
  const hasBlueprint = activeDryRunBlueprint !== null;
  const hasPipeline  = (pipelineMissions?.length ?? 0) > 0;
  const hasArchive   = archiveRecordCount > 0;

  const getStatus = (id: string): PipelineStepStatus => {
    switch (id) {
      case "idea-intake":     return hasIdea ? "ACTIVE" : "READY";
      case "blueprint":       return hasBlueprint ? "ACTIVE" : hasIdea ? "READY" : "LOCKED";
      case "dept-analysis":   return hasBlueprint ? (hasPipeline ? "ACTIVE" : "READY") : "LOCKED";
      case "synthesis":       return hasBlueprint ? "READY" : "LOCKED";
      case "exec-blueprint":  return hasBlueprint ? "READY" : "LOCKED";
      case "task-board":      return hasBlueprint ? "READY" : "LOCKED";
      case "worker-briefs":   return hasBlueprint ? "READY" : "LOCKED";
      case "tool-access":     return hasBlueprint ? "READY" : "LOCKED";
      case "gate-review":     return hasBlueprint ? "READY" : "LOCKED";
      case "sign-off":        return hasBlueprint ? "READY" : "LOCKED";
      case "runtime-sandbox": return "DESIGN";
      case "permissions":     return "DESIGN";
      case "dry-run-preview": return "DESIGN";
      case "audit-log":       return "DESIGN";
      case "archive":         return hasArchive ? "ACTIVE" : "READY";
      default:                return "LOCKED";
    }
  };

  const statusLabel = (s: PipelineStepStatus) => {
    switch (s) {
      case "READY":    return "READY";
      case "ACTIVE":   return "IN USE";
      case "COMPLETE": return "DONE";
      case "LOCKED":   return "LOCKED";
      case "DESIGN":   return "DESIGN";
      case "FUTURE":   return "FUTURE";
    }
  };
  const statusColor = (s: PipelineStepStatus) => {
    switch (s) {
      case "READY":    return "rgba(74,222,128,0.75)";
      case "ACTIVE":   return "rgba(34,211,238,0.9)";
      case "COMPLETE": return "rgba(74,222,128,0.9)";
      case "LOCKED":   return "rgba(70,90,140,0.4)";
      case "DESIGN":   return "rgba(160,120,255,0.7)";
      case "FUTURE":   return "rgba(60,80,130,0.3)";
    }
  };
  const statusBg = (s: PipelineStepStatus) => {
    switch (s) {
      case "READY":    return "rgba(10,32,14,0.35)";
      case "ACTIVE":   return "rgba(8,28,34,0.5)";
      case "COMPLETE": return "rgba(8,26,12,0.5)";
      case "LOCKED":   return "rgba(6,9,20,0.25)";
      case "DESIGN":   return "rgba(16,10,32,0.4)";
      case "FUTURE":   return "rgba(5,8,18,0.15)";
    }
  };
  const statusBorder = (s: PipelineStepStatus) => {
    switch (s) {
      case "READY":    return "rgba(74,222,128,0.2)";
      case "ACTIVE":   return "rgba(34,211,238,0.32)";
      case "COMPLETE": return "rgba(74,222,128,0.32)";
      case "LOCKED":   return "rgba(55,75,125,0.12)";
      case "DESIGN":   return "rgba(160,120,255,0.25)";
      case "FUTURE":   return "rgba(45,60,105,0.08)";
    }
  };

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const ctaLabel  = !hasIdea ? "Start with an Idea →" : !hasBlueprint ? "Open Intake Panel →" : hasArchive ? "View Saved Concepts →" : "Continue Planning →";
  const ctaTarget = !hasIdea ? "atlas-intake" : !hasBlueprint ? "atlas-intake" : hasArchive ? "atlas-archive" : "atlas-intake";

  const nextStep = demoMode      ? "Demo mode is active — showing example missions."
    : !hasIdea      ? "Type a business idea below to begin your first planning run."
    : !hasBlueprint ? "Idea logged. Open Business Idea Intake → generate a blueprint."
    : hasPipeline   ? "Pipeline active. Continue through the department dry-runs inside Business Idea Intake."
    :                 "Blueprint ready. Work through departments → synthesis → sign-off inside the Intake panel.";

  const planningSteps   = PIPELINE_STEP_DEFS.filter(s => !["runtime-sandbox","permissions","dry-run-preview","audit-log","archive"].includes(s.id));
  const activePlanCount = planningSteps.filter(s => { const st = getStatus(s.id); return st === "ACTIVE" || st === "COMPLETE"; }).length;
  const planningPct     = Math.round((activePlanCount / planningSteps.length) * 100);
  const runtimePct      = RUNTIME_SANDBOX_READINESS.overall;
  const archivePct      = archiveRecordCount > 0 ? Math.min(100, Math.round(archiveRecordCount / ARCHIVE_MAX_RECORDS * 100)) : 0;

  const PHASES = [
    { label: "PLAN",    accent: "rgba(34,211,238,0.65)",   accentFaint: "rgba(10,28,34,0.4)",  stepIds: ["idea-intake","blueprint","dept-analysis","synthesis"] },
    { label: "BUILD",   accent: "rgba(100,160,255,0.65)",  accentFaint: "rgba(14,18,42,0.4)",  stepIds: ["exec-blueprint","task-board","worker-briefs","tool-access","gate-review"] },
    { label: "APPROVE", accent: "rgba(160,120,255,0.65)",  accentFaint: "rgba(18,10,36,0.45)", stepIds: ["sign-off","runtime-sandbox","permissions","dry-run-preview","audit-log"] },
    { label: "STORE",   accent: "rgba(74,222,128,0.65)",   accentFaint: "rgba(10,28,14,0.35)", stepIds: ["archive"] },
  ];

  return (
    <div className="rounded-lg overflow-hidden" style={{
      border:     "1px solid rgba(100,160,255,0.22)",
      background: "rgba(7,11,26,0.92)",
    }}>
      {/* Header — always visible */}
      <div
        className="flex items-center justify-between px-2.5 py-2 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(70,110,190,0.1)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{
            background: "rgba(34,211,238,0.8)", boxShadow: "0 0 5px rgba(34,211,238,0.4)",
          }} />
          <span className="text-[8.5px] font-mono font-bold tracking-wide" style={{ color: "rgba(175,205,255,0.9)" }}>
            AI Work Factory
          </span>
          <span className="text-[5.5px] font-mono px-1 rounded" style={{
            color: "rgba(34,211,238,0.65)", border: "1px solid rgba(34,211,238,0.22)", background: "rgba(10,28,34,0.4)",
          }}>
            {planningPct}% planned
          </span>
          <span className="text-[5.5px] font-mono px-1 rounded" style={{
            color: "rgba(248,113,113,0.6)", border: "1px solid rgba(248,113,113,0.18)", background: "rgba(40,8,8,0.2)",
          }}>
            EXECUTION LOCKED
          </span>
        </div>
        <span className="text-[5.5px] font-mono" style={{ color: "rgba(65,85,135,0.4)" }}>
          {collapsed ? "▼" : "▲"}
        </span>
      </div>

      {!collapsed && (
        <div className="px-2.5 py-2 space-y-2">

          {/* Why this matters */}
          <div className="text-[6.5px] font-mono" style={{ color: "rgba(100,130,185,0.55)", lineHeight: "1.5" }}>
            Atlas shows where an idea is in the factory: analysis, planning, review, sandbox, or archive.
          </div>

          {/* Factory progress bars */}
          <div className="rounded px-2 py-1.5 space-y-1" style={{
            background: "rgba(0,0,0,0.2)", border: "1px solid rgba(55,85,155,0.1)",
          }}>
            <div className="text-[5.5px] font-mono mb-0.5" style={{ color: "rgba(65,85,140,0.45)" }}>FACTORY PROGRESS</div>
            {[
              { label: "Planning pipeline", pct: planningPct, color: "rgba(34,211,238,0.6)",   display: `${planningPct}%` },
              { label: "Runtime design",    pct: runtimePct,  color: "rgba(160,120,255,0.55)", display: `${runtimePct}%` },
              { label: "Archive",           pct: archivePct,  color: "rgba(74,222,128,0.55)",  display: archivePct > 0 ? `${archivePct}%` : "0%" },
              { label: "Execution",         pct: 0,           color: "rgba(248,113,113,0.4)",  display: "LOCKED" },
            ].map(row => (
              <div key={row.label} className="flex items-center gap-1.5">
                <span className="text-[5.5px] font-mono w-[86px] shrink-0 truncate" style={{ color: "rgba(90,115,165,0.55)" }}>{row.label}</span>
                <div className="flex-1 h-1 rounded-full" style={{ background: "rgba(255,255,255,0.04)" }}>
                  <div className="h-1 rounded-full transition-all" style={{ width: `${row.pct}%`, background: row.color }} />
                </div>
                <span className="text-[5.5px] font-mono w-9 text-right shrink-0 font-semibold" style={{ color: row.color }}>
                  {row.display}
                </span>
              </div>
            ))}
          </div>

          {/* Next action + primary CTA */}
          <div className="rounded px-2 py-1.5 space-y-1.5" style={{
            background: hasIdea ? "rgba(8,24,32,0.55)" : "rgba(8,28,12,0.45)",
            border:     `1px solid ${hasIdea ? "rgba(34,211,238,0.22)" : "rgba(74,222,128,0.22)"}`,
          }}>
            <div className="text-[5.5px] font-mono" style={{ color: "rgba(70,100,155,0.5)" }}>NEXT ACTION</div>
            <div className="text-[7px] font-mono leading-relaxed" style={{
              color: hasIdea ? "rgba(120,195,225,0.88)" : "rgba(100,185,120,0.88)",
            }}>
              {nextStep}
            </div>
            <button
              onClick={() => { jumpTo(ctaTarget); onFeedEntry("Human", `Command Center: ${ctaLabel}`); }}
              className="w-full py-1.5 rounded font-mono font-bold tracking-wide transition-opacity hover:opacity-90"
              style={{
                fontSize:   "7.5px",
                background: hasIdea ? "rgba(34,211,238,0.1)" : "rgba(74,222,128,0.1)",
                border:     `1px solid ${hasIdea ? "rgba(34,211,238,0.32)" : "rgba(74,222,128,0.32)"}`,
                color:      hasIdea ? "rgba(34,211,238,0.92)" : "rgba(74,222,128,0.92)",
              }}
            >
              {ctaLabel}
            </button>
          </div>

          {/* Phase-based pipeline flow */}
          <div>
            <div className="text-[5.5px] font-mono mb-1.5" style={{ color: "rgba(65,85,140,0.45)" }}>
              PIPELINE FLOW — 15 STAGES — 4 PHASES
            </div>
            <div className="space-y-1">
              {PHASES.map((phase, pi) => {
                const phaseSteps  = PIPELINE_STEP_DEFS.filter(s => phase.stepIds.includes(s.id));
                const phaseActive = phaseSteps.some(s => getStatus(s.id) === "ACTIVE");
                const phaseAllLocked = phaseSteps.every(s => getStatus(s.id) === "LOCKED");
                const phaseHasReady  = phaseSteps.some(s => getStatus(s.id) === "READY");

                const phaseAccent = phaseActive
                  ? phase.accent
                  : phaseAllLocked
                  ? "rgba(50,68,118,0.25)"
                  : phase.accent.replace(/[\d.]+\)$/, "0.35)");

                return (
                  <div key={phase.label}>
                    <div className="rounded overflow-hidden" style={{
                      borderLeft: `2px solid ${phaseAccent}`,
                      background: phaseActive ? phase.accentFaint : "rgba(0,0,0,0.12)",
                      border:     "1px solid rgba(255,255,255,0.03)",
                      borderLeftWidth: "2px",
                      borderLeftColor: phaseAccent,
                    }}>
                      {/* Phase header */}
                      <div className="flex items-center gap-1.5 px-1.5 py-1" style={{
                        borderBottom: "1px solid rgba(255,255,255,0.035)",
                      }}>
                        <span className="text-[6.5px] font-mono font-bold tracking-widest" style={{ color: phaseAccent }}>
                          {phase.label}
                        </span>
                        <span className="text-[5px] font-mono" style={{ color: "rgba(70,90,140,0.35)" }}>
                          {phaseSteps.length}
                        </span>
                        <div className="ml-auto">
                          {phaseActive    && <span className="text-[5px] font-mono px-1 rounded" style={{ color: phase.accent, border: `1px solid ${phase.accent.replace(/[\d.]+\)$/, "0.28)")}`, background: phase.accentFaint }}>ACTIVE</span>}
                          {!phaseActive && phaseHasReady   && <span className="text-[5px] font-mono" style={{ color: "rgba(74,222,128,0.55)" }}>READY</span>}
                          {phaseAllLocked && <span className="text-[5px] font-mono" style={{ color: "rgba(55,72,120,0.4)" }}>LOCKED</span>}
                        </div>
                      </div>

                      {/* Phase steps */}
                      <div className="px-1.5 py-1 space-y-0.5">
                        {phaseSteps.map(step => {
                          const st    = getStatus(step.id);
                          const isExp = expandedStep === step.id;
                          return (
                            <div key={step.id}>
                              <button
                                onClick={() => setExpandedStep(isExp ? null : step.id)}
                                className="w-full flex items-center gap-1.5 py-0.5 text-left hover:opacity-90 transition-opacity"
                              >
                                <span className="w-4 h-4 rounded flex items-center justify-center shrink-0 text-[5.5px] font-mono font-bold" style={{
                                  background: statusBg(st),
                                  border:     `1px solid ${statusBorder(st)}`,
                                  color:      statusColor(st),
                                }}>
                                  {step.num}
                                </span>
                                <span className="flex-1 text-[6px] font-mono text-left truncate" style={{
                                  color: st === "LOCKED" ? "rgba(62,82,132,0.48)" : "rgba(155,182,230,0.82)",
                                }}>
                                  {step.label}
                                </span>
                                <span className="text-[5px] font-mono shrink-0 px-0.5 rounded" style={{
                                  color:      statusColor(st),
                                  border:     `1px solid ${statusColor(st).replace(/[\d.]+\)$/, "0.2)")}`,
                                  background: statusColor(st).replace(/[\d.]+\)$/, "0.05)"),
                                }}>
                                  {statusLabel(st)}
                                </span>
                                <span className="text-[4.5px] shrink-0 ml-0.5" style={{ color: "rgba(50,70,120,0.3)" }}>
                                  {isExp ? "▲" : "▼"}
                                </span>
                              </button>
                              {isExp && (
                                <div className="mt-0.5 ml-5 rounded px-1.5 py-1 space-y-0.5" style={{
                                  background: "rgba(0,0,0,0.18)",
                                  border:     `1px solid ${statusBorder(st)}`,
                                }}>
                                  <div className="text-[6px] font-mono" style={{ color: "rgba(125,158,215,0.68)", lineHeight: "1.4" }}>
                                    {step.desc}
                                  </div>
                                  <div className="text-[5.5px] font-mono" style={{ color: "rgba(65,88,142,0.5)" }}>
                                    📍 {step.location}
                                  </div>
                                  {st !== "LOCKED" && st !== "FUTURE" && (
                                    <div className="text-[5.5px] font-mono" style={{ color: statusColor(st) }}>
                                      → {step.action}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Phase connector arrow */}
                    {pi < PHASES.length - 1 && (
                      <div className="flex items-center justify-center py-0.5">
                        <span style={{ color: "rgba(50,70,130,0.3)", fontSize: "8px" }}>↓</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick jump buttons */}
          <div>
            <div className="text-[5.5px] font-mono mb-1" style={{ color: "rgba(65,85,140,0.45)" }}>QUICK JUMP</div>
            <div className="grid grid-cols-2 gap-1">
              {[
                { label: "Idea Intake",   id: "atlas-intake"        },
                { label: "Mission Queue", id: "atlas-mission-queue"  },
                { label: "Pipeline",      id: "atlas-pipeline"       },
                { label: "Saved Concepts",id: "atlas-archive"        },
              ].map(({ label, id }) => (
                <button
                  key={id}
                  onClick={() => { jumpTo(id); onFeedEntry("Human", `Jumped to: ${label}`); }}
                  className="px-1.5 py-1 rounded text-[6px] font-mono text-center transition-opacity hover:opacity-90"
                  style={{
                    background: "rgba(35,55,115,0.12)",
                    border:     "1px solid rgba(55,85,155,0.2)",
                    color:      "rgba(110,148,218,0.65)",
                  }}
                >
                  ↗ {label}
                </button>
              ))}
            </div>
          </div>

          {/* System status — collapsed by default in v2 */}
          <div>
            <button
              onClick={() => setShowStatus(v => !v)}
              className="w-full flex items-center justify-between"
            >
              <span className="text-[5.5px] font-mono" style={{ color: "rgba(65,85,140,0.45)" }}>SYSTEM STATUS</span>
              <span className="text-[5px] font-mono" style={{ color: "rgba(50,70,130,0.35)" }}>
                {showStatus ? "▲ hide" : "▼ show"}
              </span>
            </button>
            {showStatus && (
              <div className="mt-1 rounded px-2 py-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5" style={{
                background: "rgba(0,0,0,0.2)", border: "1px solid rgba(55,85,155,0.1)",
              }}>
                {[
                  { label: "Concept",         value: hasBlueprint ? (activeDryRunBlueprint?.conceptName?.slice(0, 18) ?? "Blueprint ready") : hasIdea ? "Idea logged" : "None", color: hasIdea ? "rgba(34,211,238,0.7)" : "rgba(70,95,150,0.45)" },
                  { label: "Execution",        value: "LOCKED",           color: "rgba(248,113,113,0.65)" },
                  { label: "Workers active",   value: `0 / ${WORKER_REGISTRY.length}`, color: "rgba(75,100,155,0.5)" },
                  { label: "Tools connected",  value: "0",                color: "rgba(75,100,155,0.5)" },
                  { label: "Runtime",          value: "Not connected",    color: "rgba(75,100,155,0.5)" },
                  { label: "Avatar",           value: "Parked",           color: "rgba(195,158,58,0.55)" },
                  { label: "Archive",          value: `${archiveRecordCount} / ${ARCHIVE_MAX_RECORDS}`, color: archiveRecordCount > 0 ? "rgba(160,120,255,0.65)" : "rgba(75,100,155,0.45)" },
                ].map(({ label, value, color }) => (
                  <div key={label} className="flex justify-between items-baseline gap-1 min-w-0">
                    <span className="text-[5px] font-mono truncate" style={{ color: "rgba(68,90,145,0.5)" }}>{label}</span>
                    <span className="text-[5px] font-mono font-semibold truncate text-right" style={{ color }}>{value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Execution lock — compact inline */}
          <div className="rounded px-2 py-1" style={{
            background: "rgba(38,6,6,0.22)", border: "1px solid rgba(248,113,113,0.12)",
          }}>
            <span className="text-[6px] font-mono font-semibold" style={{ color: "rgba(248,113,113,0.72)" }}>
              Execution locked by design —{" "}
            </span>
            <span className="text-[6px] font-mono" style={{ color: "rgba(158,118,118,0.6)" }}>
              Atlas plans, simulates, reviews, and archives. No external actions taken.
            </span>
          </div>

          {/* Example flow toggle */}
          <div>
            <button
              onClick={() => { setShowExampleFlow(v => !v); if (!showExampleFlow) onFeedEntry("Human", "Example flow viewed"); }}
              className="text-[6px] font-mono px-2 py-0.5 rounded w-full text-left transition-opacity hover:opacity-90"
              style={{
                color:      showExampleFlow ? "rgba(34,211,238,0.7)" : "rgba(80,110,175,0.5)",
                background: showExampleFlow ? "rgba(8,24,32,0.4)"    : "transparent",
                border:     `1px solid ${showExampleFlow ? "rgba(34,211,238,0.15)" : "rgba(45,65,120,0.2)"}`,
              }}
            >
              {showExampleFlow ? "▲ Hide Example Flow" : "▼ Show Example Flow"}
            </button>
            {showExampleFlow && (
              <div className="mt-1 rounded px-2 py-1.5" style={{
                background: "rgba(9,16,38,0.55)", border: "1px solid rgba(55,85,155,0.12)",
              }}>
                <div className="text-[5.5px] font-mono mb-1" style={{ color: "rgba(65,95,158,0.45)" }}>
                  EXAMPLE FLOW — UI ONLY — NO DATA CREATED
                </div>
                <div className="text-[6px] font-mono space-y-1" style={{ color: "rgba(115,148,212,0.62)", lineHeight: "1.5" }}>
                  <div><span style={{ color: "rgba(34,211,238,0.68)" }}>Idea:</span> "Subscription meal kit, Cape Town"</div>
                  <div><span style={{ color: "rgba(34,211,238,0.58)" }}>Blueprint:</span> Market, departments, risks identified</div>
                  <div><span style={{ color: "rgba(34,211,238,0.52)" }}>Departments:</span> Marketing, Ops, Finance, Tech, Legal</div>
                  <div><span style={{ color: "rgba(34,211,238,0.46)" }}>Synthesis:</span> Go / no-go / refine recommendation</div>
                  <div><span style={{ color: "rgba(100,145,255,0.58)" }}>Plans:</span> Task board, briefs, gate review</div>
                  <div><span style={{ color: "rgba(160,120,255,0.58)" }}>Sign-off:</span> 7 planning checkpoints confirmed</div>
                  <div><span style={{ color: "rgba(160,120,255,0.5)" }}>Preview:</span> Sandbox, permissions, dry-run</div>
                  <div><span style={{ color: "rgba(74,222,128,0.58)" }}>Archive:</span> Planning snapshot saved locally</div>
                  <div className="text-[5.5px] mt-1 pt-1 italic" style={{
                    borderTop: "1px solid rgba(35,55,100,0.22)", color: "rgba(200,90,90,0.4)",
                  }}>
                    Nothing executes. No emails sent. No tasks dispatched.
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}

// ── Center Pipeline Indicator (HUD) ──────────────────────────────

function CenterPipelineIndicator({
  missions,
  activeDryRunBlueprint,
  pipelineMissions,
  archiveRecordCount,
}: {
  missions:              Mission[];
  activeDryRunBlueprint: BusinessConceptBlueprint | null;
  pipelineMissions:      DbMission[] | null;
  archiveRecordCount:    number;
}) {
  const hasIdea      = missions.length > 0 || activeDryRunBlueprint !== null;
  const hasBlueprint = activeDryRunBlueprint !== null;
  const hasPipeline  = (pipelineMissions?.length ?? 0) > 0;
  const hasArchive   = archiveRecordCount > 0;

  const currentPhase = !hasBlueprint ? "PLAN" : hasArchive ? "STORE" : "BUILD";

  const PHASE_RAIL: { label: string; on: boolean; color: string }[] = [
    { label: "PLAN",    on: hasIdea,      color: "#22d3ee" },
    { label: "BUILD",   on: hasBlueprint, color: "#60a5fa" },
    { label: "APPROVE", on: false,        color: "#a78bfa" },
    { label: "STORE",   on: hasArchive,   color: "#4ade80" },
  ];

  const stageName = !hasIdea
    ? "Idea Intake"
    : !hasBlueprint
    ? "Business Blueprint"
    : hasPipeline
    ? "Department Analysis"
    : "Execution Blueprint";

  const phaseColor =
    currentPhase === "PLAN"  ? "#22d3ee" :
    currentPhase === "BUILD" ? "#60a5fa" : "#4ade80";

  const ctaLabel  = !hasIdea ? "Start with an Idea →" : !hasBlueprint ? "Open Intake →" : hasArchive ? "View Archive →" : "Continue Planning →";
  const ctaTarget = !hasIdea ? "atlas-intake" : !hasBlueprint ? "atlas-intake" : hasArchive ? "atlas-archive" : "atlas-intake";

  const jumpTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="w-full shrink-0 flex flex-col gap-2" style={{
      background:   "rgba(8,13,35,0.75)",
      border:       "1px solid rgba(50,70,130,0.4)",
      borderRadius: "8px",
      padding:      "10px 12px",
    }}>
      {/* Stage + phase badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[8px] font-mono uppercase tracking-widest" style={{ color: "rgba(80,110,160,0.55)" }}>Current stage</span>
          <span className="text-[10px] font-mono font-bold truncate" style={{ color: "rgba(200,220,255,0.9)" }}>{stageName}</span>
        </div>
        <span className="text-[8px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0" style={{
          color:      phaseColor,
          background: `${phaseColor}14`,
          border:     `1px solid ${phaseColor}33`,
        }}>{currentPhase}</span>
      </div>

      {/* Phase rail */}
      <div className="flex items-center gap-0.5">
        {PHASE_RAIL.map((p, i) => (
          <div key={p.label} className="flex items-center gap-0.5 flex-1">
            <div className="flex-1 text-center py-[3px] rounded text-[7px] font-mono font-bold tracking-wide" style={{
              color:      p.on ? p.color : "rgba(55,75,115,0.55)",
              background: p.on ? `${p.color}12` : "rgba(15,22,50,0.5)",
              border:     `1px solid ${p.on ? p.color + "30" : "rgba(35,50,90,0.35)"}`,
            }}>{p.label}</div>
            {i < PHASE_RAIL.length - 1 && (
              <span className="text-[6px] shrink-0" style={{ color: "rgba(50,70,110,0.4)" }}>›</span>
            )}
          </div>
        ))}
      </div>

      {/* CTA */}
      <button
        onClick={() => jumpTo(ctaTarget)}
        className="w-full text-[9px] font-mono py-1 px-2 rounded transition-all"
        style={{
          background: "rgba(34,211,238,0.07)",
          border:     "1px solid rgba(34,211,238,0.22)",
          color:      "#22d3ee",
        }}
      >{ctaLabel}</button>

      {/* Locked footer */}
      <div className="text-[7px] font-mono text-center" style={{ color: "rgba(55,75,115,0.5)" }}>
        Execution locked · Workers 0/17 · Tools 0
      </div>
    </div>
  );
}

// ── Worker Registry Overview Panel ───────────────────────────────

const WORKER_DEPT_GROUPS: {
  label:   string;
  purpose: string;
  color:   string;
  divs:    string[];
}[] = [
  { label: "Leadership",          purpose: "Command, routing, strategic direction",               color: "#22d3ee", divs: ["Core", "Leadership"] },
  { label: "Strategy & Product",  purpose: "Product vision, UX design, roadmapping",              color: "#60a5fa", divs: ["Product"] },
  { label: "Research & Finance",  purpose: "Market intelligence, financial modeling, compliance", color: "#a78bfa", divs: ["Research", "Finance", "Legal"] },
  { label: "Build & QA",          purpose: "Architecture, code, testing, deployment",             color: "#f59e0b", divs: ["Engineering"] },
  { label: "Marketing & Sales",   purpose: "Growth, sales playbooks, content strategy",           color: "#f472b6", divs: ["Marketing", "Sales"] },
  { label: "Operations & Support",purpose: "Ops planning, customer experience",                   color: "#34d399", divs: ["Operations", "Support"] },
  { label: "Data & Analytics",    purpose: "Data insights, reporting, trend analysis",            color: "#fb923c", divs: ["Data"] },
];

function WorkerRegistryOverviewPanel() {
  const [collapsed,        setCollapsed]        = useState(false);
  const [showCapabilities, setShowCapabilities] = useState(false);
  const [showLimitations,  setShowLimitations]  = useState(false);

  const jumpTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div style={{
      background:   "rgba(8,12,32,0.72)",
      border:       "1px solid rgba(50,70,130,0.4)",
      borderRadius: "8px",
      padding:      "10px 12px",
      display:      "flex",
      flexDirection:"column",
      gap:          "8px",
    }}>
      {/* Header row */}
      <div
        className="flex items-start justify-between gap-2 cursor-pointer select-none"
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] font-mono font-bold" style={{ color: "rgba(200,220,255,0.9)" }}>
            AI Worker Departments
          </span>
          <span className="text-[7px] font-mono" style={{ color: "rgba(75,100,155,0.65)" }}>
            17 specialist workers · All locked until execution is approved
          </span>
        </div>
        <span className="text-[8px] font-mono shrink-0 mt-0.5" style={{ color: "rgba(70,95,140,0.5)" }}>
          {collapsed ? "▶" : "▼"}
        </span>
      </div>

      {/* Badge row */}
      {!collapsed && (
        <div className="flex flex-wrap gap-1">
          {([
            { label: "17 WORKERS",        color: "#60a5fa" },
            { label: "EXECUTION LOCKED",  color: "#f87171" },
            { label: "0 ACTIVE",          color: "rgba(100,120,160,0.6)" },
            { label: "CHARTERS COMPLETE", color: "#4ade80" },
          ] as { label: string; color: string }[]).map(b => (
            <span key={b.label} className="text-[6.5px] font-mono font-bold px-1.5 py-0.5 rounded" style={{
              color:      b.color,
              background: `${b.color}12`,
              border:     `1px solid ${b.color}28`,
            }}>{b.label}</span>
          ))}
        </div>
      )}

      {!collapsed && (
        <>
          {/* Department groups */}
          <div className="flex flex-col gap-1">
            {WORKER_DEPT_GROUPS.map(g => {
              const workers = WORKER_REGISTRY.filter(w => g.divs.includes(w.division));
              return (
                <div key={g.label} style={{
                  background:   "rgba(12,18,45,0.55)",
                  border:       "1px solid rgba(35,50,90,0.35)",
                  borderLeft:   `2px solid ${g.color}50`,
                  borderRadius: "4px",
                  padding:      "6px 8px",
                  display:      "flex",
                  flexDirection:"column",
                  gap:          "3px",
                }}>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[8px] font-mono font-bold" style={{ color: g.color }}>{g.label}</span>
                    <span className="text-[7px] font-mono" style={{ color: "rgba(65,85,130,0.7)" }}>{workers.length} workers</span>
                  </div>
                  <div className="text-[6.5px] font-mono" style={{ color: "rgba(90,120,170,0.6)" }}>{g.purpose}</div>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {workers.map(w => (
                      <span key={w.id} className="text-[6px] font-mono px-1 py-0.5 rounded" style={{
                        color:      "rgba(130,160,210,0.65)",
                        background: "rgba(25,35,75,0.5)",
                        border:     "1px solid rgba(40,55,100,0.3)",
                      }}>{w.charter.callSign}</span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* What this team can do */}
          <div>
            <button
              className="flex items-center gap-1 w-full"
              onClick={() => setShowCapabilities(c => !c)}
            >
              <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(74,222,128,0.75)" }}>
                What this team can do
              </span>
              <span className="text-[7px] font-mono ml-auto" style={{ color: "rgba(60,80,120,0.5)" }}>
                {showCapabilities ? "▲" : "▼"}
              </span>
            </button>
            {showCapabilities && (
              <div className="flex flex-col gap-0.5 mt-1">
                {[
                  "Analyze business ideas",
                  "Research markets",
                  "Plan products",
                  "Design architecture",
                  "Draft build plans",
                  "QA plan validation",
                  "Plan marketing & sales",
                  "Prepare ops & support",
                  "Report data insights",
                ].map(item => (
                  <div key={item} className="flex items-start gap-1 text-[6.5px] font-mono" style={{ color: "rgba(120,160,200,0.65)" }}>
                    <span style={{ color: "rgba(74,222,128,0.5)", flexShrink: 0 }}>·</span>
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* What this team cannot do yet */}
          <div>
            <button
              className="flex items-center gap-1 w-full"
              onClick={() => setShowLimitations(c => !c)}
            >
              <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.75)" }}>
                What this team cannot do yet
              </span>
              <span className="text-[7px] font-mono ml-auto" style={{ color: "rgba(60,80,120,0.5)" }}>
                {showLimitations ? "▲" : "▼"}
              </span>
            </button>
            {showLimitations && (
              <div className="flex flex-col gap-0.5 mt-1">
                {[
                  "Execute tasks",
                  "Access external tools",
                  "Send messages",
                  "Deploy or push code",
                  "Access accounts",
                  "Modify files",
                ].map(item => (
                  <div key={item} className="flex items-start gap-1 text-[6.5px] font-mono" style={{ color: "rgba(248,113,113,0.5)" }}>
                    <span style={{ flexShrink: 0 }}>✗</span>
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick action */}
          <button
            onClick={() => jumpTo("atlas-workers")}
            className="w-full text-[8px] font-mono py-1 px-2 rounded transition-all"
            style={{
              background: "rgba(96,165,250,0.07)",
              border:     "1px solid rgba(96,165,250,0.2)",
              color:      "#60a5fa",
            }}
          >
            Inspect Worker Registry ↗
          </button>

          {/* Progress / coverage strip */}
          <div className="flex flex-col gap-1 rounded px-2 py-1.5" style={{
            background: "rgba(10,14,32,0.55)",
            border:     "1px solid rgba(35,50,90,0.3)",
          }}>
            {([
              { label: "Charters",  value: "17 / 17",        color: "#4ade80" },
              { label: "Active",    value: "0 / 17",          color: "rgba(248,113,113,0.6)" },
              { label: "Runtime",   value: "Not connected",   color: "rgba(70,90,130,0.55)" },
              { label: "Tools",     value: "Not connected",   color: "rgba(70,90,130,0.55)" },
              { label: "Execution", value: "Locked",          color: "rgba(248,113,113,0.6)" },
            ] as { label: string; value: string; color: string }[]).map(s => (
              <div key={s.label} className="flex items-center justify-between gap-1">
                <span className="text-[7px] font-mono" style={{ color: "rgba(65,85,130,0.6)" }}>{s.label}</span>
                <span className="text-[7px] font-mono font-bold" style={{ color: s.color }}>{s.value}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ── Mission Queue Summary Panel ───────────────────────────────────

const SAMPLE_IDEA_TEXT = "Create a subscription meal-planning assistant for busy parents.";

function MissionQueueSummaryPanel({
  missions,
  activeDryRunBlueprint,
  pipelineMissions,
  archiveRecordCount,
}: {
  missions:              Mission[];
  activeDryRunBlueprint: BusinessConceptBlueprint | null;
  pipelineMissions:      DbMission[] | null;
  archiveRecordCount:    number;
}) {
  const [collapsed,      setCollapsed]      = useState(false);
  const [showSampleIdea, setShowSampleIdea] = useState(false);

  const hasIdea      = missions.length > 0 || activeDryRunBlueprint !== null;
  const hasBlueprint = activeDryRunBlueprint !== null;
  const hasPipeline  = (pipelineMissions?.length ?? 0) > 0;
  const hasArchive   = archiveRecordCount > 0;

  const jumpTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  // Stats
  const blueprintCount = hasBlueprint ? 1 : 0;
  const pipelineCount  = pipelineMissions?.length ?? 0;
  const attention      = missions.filter(m => m.status === "BLOCKED" || m.status === "READY_FOR_REVIEW").length;

  // Buckets
  const newIdeas  = missions.filter(m => m.stage === "Idea Intake").length;
  const bpReady   = !hasPipeline ? blueprintCount : 0;
  const archived  = archiveRecordCount;

  // Next action
  const nextAction = !hasIdea
    ? { label: "Open Intake →",      target: "atlas-intake",   msg: "Type your first business idea below." }
    : !hasBlueprint
    ? { label: "Create Blueprint →", target: "atlas-intake",   msg: "Open Idea Intake and create a blueprint." }
    : !hasPipeline
    ? { label: "Send to Pipeline →", target: "atlas-intake",   msg: "Approve and send blueprint to pipeline." }
    : hasArchive
    ? { label: "View Archive →",     target: "atlas-archive",  msg: "Open Saved Concepts." }
    : { label: "Review Analysis →",  target: "atlas-pipeline", msg: "Review department analysis / synthesis." };

  const STATS: { val: string; label: string; color: string }[] = [
    { val: String(missions.length), label: "ideas",      color: missions.length  > 0 ? "#60a5fa" : "rgba(70,90,130,0.5)" },
    { val: String(blueprintCount),  label: "blueprints", color: blueprintCount   > 0 ? "#a78bfa" : "rgba(70,90,130,0.5)" },
    { val: String(pipelineCount),   label: "pipeline",   color: pipelineCount    > 0 ? "#22d3ee" : "rgba(70,90,130,0.5)" },
    { val: String(archived),        label: "archived",   color: archived         > 0 ? "#4ade80" : "rgba(70,90,130,0.5)" },
    { val: String(attention),       label: "attention",  color: attention        > 0 ? "#f59e0b" : "rgba(70,90,130,0.5)" },
  ];

  const BUCKETS: { label: string; count: number; desc: string; color: string }[] = [
    { label: "New Ideas",        count: newIdeas,      desc: "Entered, not yet blueprinted",        color: "#60a5fa" },
    { label: "Blueprint Ready",  count: bpReady,       desc: "Blueprint ready, not yet in pipeline", color: "#a78bfa" },
    { label: "In Pipeline",      count: pipelineCount, desc: "Sent to pipeline for analysis",        color: "#22d3ee" },
    { label: "Archived / Saved", count: archived,      desc: "Saved to concept archive",             color: "#4ade80" },
    { label: "Needs Attention",  count: attention,     desc: "Blocked or awaiting review",           color: "#f59e0b" },
  ];

  return (
    <div style={{
      background:    "rgba(8,12,32,0.72)",
      border:        "1px solid rgba(50,70,130,0.4)",
      borderRadius:  "8px",
      padding:       "10px 12px",
      display:       "flex",
      flexDirection: "column",
      gap:           "8px",
    }}>
      {/* Header */}
      <div
        className="flex items-start justify-between gap-2 cursor-pointer select-none"
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] font-mono font-bold" style={{ color: "rgba(200,220,255,0.9)" }}>
            Mission Queue Summary
          </span>
          <span className="text-[7px] font-mono" style={{ color: "rgba(75,100,155,0.65)" }}>
            Ideas moving through the factory. Planning only — execution locked.
          </span>
        </div>
        <span className="text-[8px] font-mono shrink-0 mt-0.5" style={{ color: "rgba(70,95,140,0.5)" }}>
          {collapsed ? "▶" : "▼"}
        </span>
      </div>

      {/* Badge row */}
      {!collapsed && (
        <div className="flex flex-wrap gap-1">
          {([
            { label: "LOCAL QUEUE",      color: "#60a5fa" },
            { label: "PLANNING ONLY",    color: "#a78bfa" },
            { label: "EXECUTION LOCKED", color: "#f87171" },
          ] as { label: string; color: string }[]).map(b => (
            <span key={b.label} className="text-[6.5px] font-mono font-bold px-1.5 py-0.5 rounded" style={{
              color:      b.color,
              background: `${b.color}12`,
              border:     `1px solid ${b.color}28`,
            }}>{b.label}</span>
          ))}
        </div>
      )}

      {!collapsed && (
        <>
          {/* Summary stats */}
          <div className="grid grid-cols-5 gap-0 rounded overflow-hidden" style={{
            border:     "1px solid rgba(35,50,90,0.35)",
            background: "rgba(10,14,32,0.55)",
          }}>
            {STATS.map((s, i) => (
              <div key={s.label} className="flex flex-col items-center py-1.5"
                style={{ borderRight: i < STATS.length - 1 ? "1px solid rgba(35,50,90,0.3)" : "none" }}>
                <span className="text-[10px] font-mono font-bold leading-none" style={{ color: s.color }}>{s.val}</span>
                <span className="text-[5.5px] font-mono uppercase leading-tight mt-0.5"
                  style={{ color: "rgba(60,80,130,0.6)" }}>{s.label}</span>
              </div>
            ))}
          </div>

          {/* Queue stage buckets */}
          <div className="flex flex-col gap-1">
            {BUCKETS.map(b => (
              <div key={b.label} className="flex items-center gap-2 px-2 py-1.5" style={{
                background:   "rgba(12,18,45,0.55)",
                border:       "1px solid rgba(35,50,90,0.35)",
                borderLeft:   `2px solid ${b.count > 0 ? b.color + "55" : "rgba(35,50,90,0.45)"}`,
                borderRadius: "4px",
              }}>
                <span className="text-[11px] font-mono font-bold w-4 shrink-0 text-right" style={{
                  color: b.count > 0 ? b.color : "rgba(55,75,115,0.5)",
                }}>{b.count}</span>
                <div className="flex flex-col gap-0 min-w-0">
                  <span className="text-[7.5px] font-mono font-bold truncate" style={{
                    color: b.count > 0 ? "rgba(190,210,255,0.8)" : "rgba(65,85,130,0.5)",
                  }}>{b.label}</span>
                  <span className="text-[6px] font-mono" style={{
                    color: b.count > 0 ? "rgba(90,120,170,0.6)" : "rgba(50,68,110,0.45)",
                  }}>{b.count > 0 ? b.desc : "empty"}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Next mission action */}
          <div className="flex flex-col gap-1.5 rounded px-2 py-2" style={{
            background: "rgba(10,14,32,0.55)",
            border:     "1px solid rgba(35,50,90,0.35)",
          }}>
            <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(200,220,255,0.7)" }}>
              Next action
            </span>
            <span className="text-[7px] font-mono" style={{ color: "rgba(120,155,200,0.7)" }}>
              {nextAction.msg}
            </span>
            <button
              onClick={() => jumpTo(nextAction.target)}
              className="text-[8px] font-mono py-1 px-2 rounded transition-all"
              style={{
                background: "rgba(34,211,238,0.07)",
                border:     "1px solid rgba(34,211,238,0.2)",
                color:      "#22d3ee",
              }}
            >{nextAction.label}</button>
          </div>

          {/* Empty queue state + sample idea */}
          {!hasIdea && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[7px] font-mono text-center" style={{ color: "rgba(80,100,150,0.6)" }}>
                Your queue is empty. Give Atlas one idea and it will start the factory flow.
              </div>
              <button
                onClick={() => setShowSampleIdea(s => !s)}
                className="w-full text-[8px] font-mono py-1 px-2 rounded transition-all"
                style={{
                  background: "rgba(251,191,36,0.07)",
                  border:     "1px solid rgba(251,191,36,0.2)",
                  color:      "#fbbf24",
                }}
              >
                {showSampleIdea ? "Hide Sample Idea" : "Show Sample Idea"}
              </button>
              {showSampleIdea && (
                <div className="rounded px-2 py-2" style={{
                  background: "rgba(251,191,36,0.05)",
                  border:     "1px solid rgba(251,191,36,0.15)",
                }}>
                  <div className="text-[7px] font-mono leading-relaxed" style={{ color: "rgba(251,191,36,0.75)" }}>
                    &ldquo;{SAMPLE_IDEA_TEXT}&rdquo;
                  </div>
                  <div className="text-[6px] font-mono mt-1" style={{ color: "rgba(80,100,150,0.5)" }}>
                    Copy and paste into the command input below.
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Factory Flow Walkthrough Panel ───────────────────────────────

const FLOW_STEPS: { n: string; title: string; desc: string; click: string; safety: string; color: string }[] = [
  { n: "1", title: "Give Atlas an idea",                  desc: "Type any business concept into the command input.",                                       click: "Type in the command box below",          safety: "No action taken",   color: "#22d3ee" },
  { n: "2", title: "Atlas creates a blueprint",           desc: "Atlas breaks the idea into departments, goals, and a structured plan.",                   click: "Open Business Idea Intake → generate",   safety: "Planning only",     color: "#60a5fa" },
  { n: "3", title: "Departments analyze it",              desc: "Each AI department previews how they would approach the concept.",                        click: "Run department dry-runs in Intake",       safety: "Simulation only",   color: "#a78bfa" },
  { n: "4", title: "Atlas synthesizes the decision",      desc: "Atlas combines all department outputs into a go / no-go / refine recommendation.",        click: "Open Synthesis in Idea Intake",           safety: "Analysis only",     color: "#f59e0b" },
  { n: "5", title: "Execution plans + worker briefs",     desc: "Atlas creates task boards, worker assignments, and a gate review.",                       click: "Open Pipeline Dashboard",                safety: "Design only",       color: "#f472b6" },
  { n: "6", title: "Human reviews, signs off, archives",  desc: "You approve, sign off, preview in the sandbox, and save the concept to the archive.",     click: "Open Execution Readiness Dashboard",      safety: "Sign-off → archive",color: "#4ade80" },
];

const FLOW_CAN_DO = [
  "Accept ideas and build concept blueprints",
  "Delegate analysis to 17 AI departments",
  "Generate synthesis reports",
  "Create execution blueprints and task boards",
  "Assign worker briefs",
  "Review tool access requirements",
  "Create sign-off and readiness records",
  "Archive completed plans",
  "Simulate dry-run outputs",
];

const FLOW_CANT_DO = [
  "Execute tasks or take real actions",
  "Connect accounts or external tools",
  "Send emails, messages, or WhatsApps",
  "Deploy code or push to GitHub",
  "Take payments or create charges",
  "Modify files or run scripts",
  "Act without future runtime and approval gates",
];

const FLOW_EXAMPLE = [
  "Idea: subscription meal-planning assistant",
  "→ Blueprint generated",
  "→ Research + Product + Finance analysis",
  "→ Synthesis: Go / Refine",
  "→ Task board + worker briefs created",
  "→ Tool access reviewed",
  "→ Human sign-off",
  "→ Sandbox preview",
  "→ Archived as saved concept",
];

function FactoryFlowWalkthroughPanel({ missionCount }: { missionCount: number }) {
  const [collapsed,   setCollapsed]   = useState(() => missionCount > 0);
  const [showCanDo,   setShowCanDo]   = useState(false);
  const [showCantDo,  setShowCantDo]  = useState(false);
  const [showExample, setShowExample] = useState(false);

  const jumpTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div style={{
      background:    "rgba(8,12,32,0.72)",
      border:        "1px solid rgba(50,70,130,0.4)",
      borderRadius:  "8px",
      padding:       "10px 12px",
      display:       "flex",
      flexDirection: "column",
      gap:           "8px",
    }}>
      {/* Header */}
      <div
        className="flex items-start justify-between gap-2 cursor-pointer select-none"
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex flex-col gap-0.5 min-w-0">
          <span className="text-[10px] font-mono font-bold" style={{ color: "rgba(200,220,255,0.9)" }}>
            How Atlas Works
          </span>
          <span className="text-[7px] font-mono" style={{ color: "rgba(75,100,155,0.65)" }}>
            From rough idea to reviewed plan — execution stays locked.
          </span>
        </div>
        <span className="text-[8px] font-mono shrink-0 mt-0.5" style={{ color: "rgba(70,95,140,0.5)" }}>
          {collapsed ? "▶" : "▼"}
        </span>
      </div>

      {/* Badge row */}
      {!collapsed && (
        <div className="flex flex-wrap gap-1">
          {([
            { label: "VISUAL GUIDE",     color: "#22d3ee" },
            { label: "PLANNING FIRST",   color: "#a78bfa" },
            { label: "EXECUTION LOCKED", color: "#f87171" },
          ] as { label: string; color: string }[]).map(b => (
            <span key={b.label} className="text-[6.5px] font-mono font-bold px-1.5 py-0.5 rounded" style={{
              color:      b.color,
              background: `${b.color}12`,
              border:     `1px solid ${b.color}28`,
            }}>{b.label}</span>
          ))}
        </div>
      )}

      {!collapsed && (
        <>
          {/* 6-step walkthrough */}
          <div className="flex flex-col gap-1">
            {FLOW_STEPS.map((s) => (
              <div key={s.n} className="flex items-start gap-2 px-2 py-1.5" style={{
                background:   "rgba(12,18,45,0.55)",
                border:       "1px solid rgba(35,50,90,0.35)",
                borderLeft:   `2px solid ${s.color}50`,
                borderRadius: "4px",
              }}>
                <span className="text-[9px] font-mono font-bold w-3.5 shrink-0 mt-px" style={{ color: s.color }}>
                  {s.n}
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="text-[8px] font-mono font-bold" style={{ color: "rgba(190,210,255,0.85)" }}>
                    {s.title}
                  </span>
                  <span className="text-[6.5px] font-mono" style={{ color: "rgba(100,130,180,0.65)" }}>
                    {s.desc}
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span className="text-[6px] font-mono" style={{ color: "rgba(80,105,155,0.6)" }}>
                      Click: {s.click}
                    </span>
                    <span className="text-[6px] font-mono px-1 rounded" style={{
                      color:      s.color,
                      background: `${s.color}10`,
                      border:     `1px solid ${s.color}20`,
                    }}>{s.safety}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* What Atlas can do now */}
          <div>
            <button
              className="flex items-center gap-1 w-full"
              onClick={() => setShowCanDo(c => !c)}
            >
              <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(74,222,128,0.75)" }}>
                What Atlas can do now
              </span>
              <span className="text-[7px] font-mono ml-auto" style={{ color: "rgba(60,80,120,0.5)" }}>
                {showCanDo ? "▲" : "▼"}
              </span>
            </button>
            {showCanDo && (
              <div className="flex flex-col gap-0.5 mt-1">
                {FLOW_CAN_DO.map(item => (
                  <div key={item} className="flex items-start gap-1 text-[6.5px] font-mono" style={{ color: "rgba(120,160,200,0.65)" }}>
                    <span style={{ color: "rgba(74,222,128,0.5)", flexShrink: 0 }}>·</span>
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* What Atlas cannot do yet */}
          <div>
            <button
              className="flex items-center gap-1 w-full"
              onClick={() => setShowCantDo(c => !c)}
            >
              <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(248,113,113,0.75)" }}>
                What Atlas cannot do yet
              </span>
              <span className="text-[7px] font-mono ml-auto" style={{ color: "rgba(60,80,120,0.5)" }}>
                {showCantDo ? "▲" : "▼"}
              </span>
            </button>
            {showCantDo && (
              <div className="flex flex-col gap-0.5 mt-1">
                {FLOW_CANT_DO.map(item => (
                  <div key={item} className="flex items-start gap-1 text-[6.5px] font-mono" style={{ color: "rgba(248,113,113,0.5)" }}>
                    <span style={{ flexShrink: 0 }}>✗</span>
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Example workflow */}
          <div>
            <button
              className="flex items-center gap-1 w-full"
              onClick={() => setShowExample(c => !c)}
            >
              <span className="text-[7.5px] font-mono font-bold" style={{ color: "rgba(251,191,36,0.7)" }}>
                Example workflow
              </span>
              <span className="text-[7px] font-mono ml-auto" style={{ color: "rgba(60,80,120,0.5)" }}>
                {showExample ? "▲" : "▼"}
              </span>
            </button>
            {showExample && (
              <div className="flex flex-col gap-0.5 mt-1 rounded px-2 py-1.5" style={{
                background: "rgba(251,191,36,0.04)",
                border:     "1px solid rgba(251,191,36,0.12)",
              }}>
                {FLOW_EXAMPLE.map((line, i) => (
                  <div key={i} className="text-[6.5px] font-mono" style={{
                    color: i === 0 ? "rgba(251,191,36,0.75)" : "rgba(120,150,200,0.6)",
                  }}>{line}</div>
                ))}
                <div className="text-[6px] font-mono mt-1" style={{ color: "rgba(60,80,120,0.45)" }}>
                  Static example — no AI called, no mission created.
                </div>
              </div>
            )}
          </div>

          {/* Start buttons */}
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => jumpTo("atlas-intake")}
              className="w-full text-[8px] font-mono py-1.5 px-2 rounded transition-all font-bold"
              style={{
                background: "rgba(34,211,238,0.09)",
                border:     "1px solid rgba(34,211,238,0.28)",
                color:      "#22d3ee",
              }}
            >
              Start with an Idea →
            </button>
            <button
              onClick={() => jumpTo("atlas-workers")}
              className="w-full text-[8px] font-mono py-1 px-2 rounded transition-all"
              style={{
                background: "rgba(96,165,250,0.07)",
                border:     "1px solid rgba(96,165,250,0.2)",
                color:      "#60a5fa",
              }}
            >
              View Worker Departments ↗
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── Runtime Permissions Schema Panel ─────────────────────────────

function RuntimePermissionsSchemaPanel({ onFeedEntry }: { onFeedEntry: (type: string, msg: string) => void }) {
  const [collapsed,      setCollapsed]      = useState(false);
  const [activeFilter,   setActiveFilter]   = useState<"ALL" | "CRITICAL" | "APPROVAL_REQUIRED" | "IRREVERSIBLE" | "TOOL_REQUIRED">("ALL");
  const [expandedRules,  setExpandedRules]  = useState<Set<string>>(() => new Set());
  const firedFeedRef = useRef(false);

  useEffect(() => {
    if (!firedFeedRef.current) {
      firedFeedRef.current = true;
      onFeedEntry("Atlas", "Runtime permissions schema viewed — all permissions blocked");
    }
  }, [onFeedEntry]);

  const summary = getRuntimePermissionSummary();

  const toggleRule = (id: string) =>
    setExpandedRules(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const filteredRules = RUNTIME_PERMISSION_RULES.filter(r => {
    if (activeFilter === "CRITICAL")          return r.riskLevel === "CRITICAL";
    if (activeFilter === "APPROVAL_REQUIRED") return r.defaultStatus === "APPROVAL_REQUIRED";
    if (activeFilter === "IRREVERSIBLE")      return r.irreversible;
    if (activeFilter === "TOOL_REQUIRED")     return r.requiresToolConnection;
    return true;
  });

  const permRiskColor = (risk: RuntimePermissionRule["riskLevel"]) => {
    if (risk === "CRITICAL") return "rgba(248,113,113,0.8)";
    if (risk === "HIGH")     return "rgba(251,146,60,0.75)";
    if (risk === "MEDIUM")   return "rgba(251,191,36,0.65)";
    return "rgba(74,222,128,0.6)";
  };

  const statusColor = (status: RuntimePermissionRule["defaultStatus"]) => {
    if (status === "BLOCKED")            return "rgba(248,113,113,0.7)";
    if (status === "APPROVAL_REQUIRED")  return "rgba(251,191,36,0.65)";
    if (status === "DENIED")             return "rgba(248,113,113,0.55)";
    return "rgba(140,160,200,0.5)";
  };

  const categoryLabel = (cat: RuntimePermissionRule["category"]) =>
    cat.replace(/_/g, " ");

  const FILTERS: { key: typeof activeFilter; label: string }[] = [
    { key: "ALL",               label: `All (${RUNTIME_PERMISSION_RULES.length})` },
    { key: "CRITICAL",          label: `Critical (${summary.criticalCount})` },
    { key: "APPROVAL_REQUIRED", label: `Approval Required (${summary.approvalRequiredCount})` },
    { key: "IRREVERSIBLE",      label: `Irreversible (${summary.irreversibleCount})` },
    { key: "TOOL_REQUIRED",     label: `Tool Required (${summary.toolConnectionRequiredCount})` },
  ];

  const FUTURE_BUTTONS = [
    { label: "Request Permission Review — Coming Next",        color: "rgba(160,120,255,0.55)", border: "rgba(160,120,255,0.15)", bg: "rgba(30,15,50,0.07)" },
    { label: "Configure Read-Only Permission — Locked",        color: "rgba(74,222,128,0.45)",  border: "rgba(74,222,128,0.12)",  bg: "rgba(10,35,15,0.05)" },
    { label: "Configure Draft-Only Permission — Locked",       color: "rgba(100,160,255,0.45)", border: "rgba(100,160,255,0.12)", bg: "rgba(15,25,50,0.05)" },
    { label: "Export Permissions Schema — Coming Next",        color: "rgba(34,211,238,0.45)",  border: "rgba(34,211,238,0.12)",  bg: "rgba(10,30,35,0.05)" },
  ];

  return (
    <div className="rounded" style={{
      border:     "1px solid rgba(160,120,255,0.18)",
      background: "rgba(12,8,22,0.65)",
    }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(160,120,255,0.1)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-bold tracking-wider" style={{ color: "rgba(160,120,255,0.8)" }}>
            RUNTIME PERMISSIONS SCHEMA
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(248,113,113,0.65)", border: "1px solid rgba(248,113,113,0.2)", background: "rgba(50,10,10,0.1)",
          }}>
            ALL BLOCKED
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[6px] font-mono" style={{ color: "rgba(100,80,140,0.4)" }}>
            {summary.totalRules} rules defined
          </span>
          <span className="text-[6px] font-mono" style={{ color: "rgba(100,80,140,0.35)" }}>
            {collapsed ? "▼" : "▲"}
          </span>
        </div>
      </div>

      {!collapsed && (
        <div className="px-2 py-1.5 space-y-2">

          {/* Subtitle + badges */}
          <div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(120,90,180,0.55)" }}>
              Permission rules for future execution. All actions currently blocked.
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "SCHEMA ONLY",             color: "rgba(160,120,255,0.6)",   bg: "rgba(30,15,50,0.1)",    border: "rgba(160,120,255,0.2)"  },
                { label: "ALL PERMISSIONS BLOCKED",  color: "rgba(248,113,113,0.65)",  bg: "rgba(50,10,10,0.1)",    border: "rgba(248,113,113,0.2)"  },
                { label: "NO EXECUTION",             color: "rgba(248,113,113,0.55)",  bg: "rgba(50,10,10,0.08)",   border: "rgba(248,113,113,0.15)" },
                { label: "HUMAN APPROVAL REQUIRED",  color: "rgba(251,191,36,0.6)",   bg: "rgba(40,32,8,0.1)",     border: "rgba(251,191,36,0.18)"  },
              ].map(b => (
                <span key={b.label} className="text-[5px] font-mono px-1 py-px rounded" style={{
                  color: b.color, background: b.bg, border: `1px solid ${b.border}`,
                }}>
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Summary grid */}
          <div className="grid grid-cols-4 gap-1">
            {[
              { label: "Total Rules",        value: summary.totalRules,                color: "rgba(160,120,255,0.7)" },
              { label: "Allowed",            value: `${summary.allowedCount} / ${summary.totalRules}`, color: "rgba(74,222,128,0.55)" },
              { label: "Blocked",            value: summary.blockedCount,              color: "rgba(248,113,113,0.7)" },
              { label: "Approval Required",  value: summary.approvalRequiredCount,     color: "rgba(251,191,36,0.65)" },
              { label: "Critical Risk",      value: summary.criticalCount,             color: "rgba(248,113,113,0.8)" },
              { label: "Irreversible",       value: summary.irreversibleCount,         color: "rgba(251,146,60,0.7)"  },
              { label: "Tool Required",      value: summary.toolConnectionRequiredCount, color: "rgba(34,211,238,0.55)" },
              { label: "Audit Required",     value: summary.auditRequiredCount,        color: "rgba(100,160,255,0.55)" },
            ].map(({ label, value, color }) => (
              <div key={label} className="rounded px-1 py-1 flex flex-col items-center" style={{
                background: "rgba(0,0,0,0.2)", border: "1px solid rgba(160,120,255,0.07)",
              }}>
                <span className="text-[9px] font-mono font-bold" style={{ color }}>{value}</span>
                <span className="text-[5px] font-mono text-center mt-0.5" style={{ color: "rgba(140,110,200,0.45)", lineHeight: "1.2" }}>{label}</span>
              </div>
            ))}
          </div>

          {/* All-false confirmation */}
          <div className="rounded px-1.5 py-1" style={{
            background: "rgba(10,5,20,0.4)", border: "1px solid rgba(74,222,128,0.12)",
          }}>
            <span className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.6)" }}>
              ✓ currentAllowed: false on all {summary.totalRules} rules — no permissions granted
            </span>
          </div>

          {/* Filter tabs */}
          <div className="flex flex-wrap gap-1">
            {FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => setActiveFilter(f.key)}
                className="text-[6px] font-mono px-1.5 py-0.5 rounded transition-opacity"
                style={{
                  color:      activeFilter === f.key ? "rgba(160,120,255,0.9)" : "rgba(120,90,160,0.45)",
                  background: activeFilter === f.key ? "rgba(160,120,255,0.12)" : "rgba(0,0,0,0.15)",
                  border:     `1px solid ${activeFilter === f.key ? "rgba(160,120,255,0.3)" : "rgba(160,120,255,0.08)"}`,
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Permission rules table */}
          <div className="space-y-0.5">
            <div className="text-[6px] font-mono mb-0.5" style={{ color: "rgba(100,80,140,0.45)" }}>
              PERMISSION RULES — {filteredRules.length} SHOWN — ALL CURRENTLY BLOCKED
            </div>
            {filteredRules.map(rule => (
              <div key={rule.id} className="rounded overflow-hidden" style={{
                border:     "1px solid rgba(160,120,255,0.08)",
                background: "rgba(0,0,0,0.2)",
              }}>
                {/* Rule row */}
                <button
                  onClick={() => toggleRule(rule.id)}
                  className="w-full flex items-center gap-1.5 px-1.5 py-1 text-left hover:opacity-90 transition-opacity"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[7px] font-mono font-semibold" style={{ color: "rgba(190,160,240,0.75)" }}>
                        {rule.label}
                      </span>
                      <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                        color: permRiskColor(rule.riskLevel),
                        border: `1px solid ${permRiskColor(rule.riskLevel).replace(/[\d.]+\)$/, "0.2)")}`,
                        background: permRiskColor(rule.riskLevel).replace(/[\d.]+\)$/, "0.04)"),
                      }}>
                        {rule.riskLevel}
                      </span>
                      <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                        color: statusColor(rule.defaultStatus),
                        border: `1px solid ${statusColor(rule.defaultStatus).replace(/[\d.]+\)$/, "0.2)")}`,
                        background: statusColor(rule.defaultStatus).replace(/[\d.]+\)$/, "0.04)"),
                      }}>
                        {rule.defaultStatus.replace(/_/g, " ")}
                      </span>
                      {rule.irreversible && (
                        <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                          color: "rgba(251,146,60,0.65)", border: "1px solid rgba(251,146,60,0.15)", background: "rgba(40,18,5,0.06)",
                        }}>
                          IRREVERSIBLE
                        </span>
                      )}
                    </div>
                    <div className="text-[5px] font-mono mt-0.5" style={{ color: "rgba(120,90,160,0.45)" }}>
                      {categoryLabel(rule.category)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.55)" }}>
                      ALLOWED: NO
                    </span>
                    <span className="text-[5px] font-mono" style={{ color: "rgba(100,80,140,0.35)" }}>
                      {expandedRules.has(rule.id) ? "▲" : "▼"}
                    </span>
                  </div>
                </button>

                {/* Expanded detail */}
                {expandedRules.has(rule.id) && (
                  <div className="px-1.5 pb-1.5 space-y-1" style={{ borderTop: "1px solid rgba(160,120,255,0.06)" }}>
                    <div className="text-[6px] font-mono mt-1" style={{ color: "rgba(160,130,200,0.6)", lineHeight: "1.4" }}>
                      {rule.description}
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { label: "Human Approval",    value: rule.requiresHumanApproval  ? "REQUIRED" : "NOT REQUIRED", ok: rule.requiresHumanApproval },
                        { label: "Tool Connection",   value: rule.requiresToolConnection ? "REQUIRED" : "NOT REQUIRED", ok: !rule.requiresToolConnection },
                        { label: "Audit Log",         value: rule.requiresAuditLog       ? "REQUIRED" : "NOT REQUIRED", ok: rule.requiresAuditLog },
                      ].map(({ label, value, ok }) => (
                        <div key={label} className="rounded px-1 py-0.5" style={{ background: "rgba(0,0,0,0.15)", border: "1px solid rgba(160,120,255,0.06)" }}>
                          <div className="text-[5px] font-mono" style={{ color: "rgba(120,90,160,0.5)" }}>{label}</div>
                          <div className="text-[5px] font-mono font-semibold" style={{ color: ok ? "rgba(74,222,128,0.6)" : "rgba(251,191,36,0.6)" }}>{value}</div>
                        </div>
                      ))}
                    </div>
                    <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.45)", fontStyle: "italic" }}>
                      ⛔ {rule.blockedReason}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Future buttons */}
          <div className="space-y-1">
            <div className="text-[6px] font-mono" style={{ color: "rgba(80,60,110,0.45)" }}>
              FUTURE PERMISSION CONFIGURATION — ALL LOCKED — EXECUTION GATE MUST BE APPROVED FIRST
            </div>
            <div className="flex flex-col gap-1">
              {FUTURE_BUTTONS.map(btn => (
                <button
                  key={btn.label}
                  disabled
                  className="w-full text-left px-2 py-1 rounded text-[7px] font-mono cursor-not-allowed"
                  style={{ opacity: 0.3, background: btn.bg, border: `1px solid ${btn.border}`, color: btn.color }}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
            PERMISSIONS SCHEMA ONLY — NO PERMISSIONS GRANTED — ALL WORKERS LOCKED — EXECUTION GATE LOCKED — NO TOOLS CONNECTED
          </div>
        </div>
      )}
    </div>
  );
}

// ── Runtime Sandbox Shell Panel ──────────────────────────────────

function RuntimeSandboxShellPanel({ onFeedEntry }: { onFeedEntry: (type: string, msg: string) => void }) {
  const [collapsed,   setCollapsed]   = useState(false);
  const [expanded,    setExpanded]    = useState<Set<string>>(() => new Set());
  const firedFeedRef = useRef(false);

  useEffect(() => {
    if (!firedFeedRef.current) {
      firedFeedRef.current = true;
      onFeedEntry("Atlas", "Runtime Sandbox Shell viewed — no execution enabled");
    }
  }, [onFeedEntry]);

  const toggleComponent = (id: string) =>
    setExpanded(prev => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  const statusLabel = (status: string) => status.replace(/_/g, " ");

  const FUTURE_BUTTONS = [
    { label: "Configure Worker Queue — Locked",       color: "rgba(251,191,36,0.55)",  bg: "rgba(40,32,8,0.08)",    border: "rgba(251,191,36,0.15)"  },
    { label: "Configure Dry-Run Executor — Locked",   color: "rgba(100,160,255,0.5)",  bg: "rgba(15,25,50,0.08)",   border: "rgba(100,160,255,0.12)" },
    { label: "Configure Tool Proxy — Locked",         color: "rgba(34,211,238,0.5)",   bg: "rgba(10,30,35,0.06)",   border: "rgba(34,211,238,0.12)"  },
    { label: "Configure Audit Log — Locked",          color: "rgba(74,222,128,0.45)",  bg: "rgba(10,35,15,0.06)",   border: "rgba(74,222,128,0.12)"  },
    { label: "Request Runtime Sandbox Review — Coming Next", color: "rgba(160,120,255,0.5)", bg: "rgba(30,15,50,0.06)", border: "rgba(160,120,255,0.12)" },
  ];

  return (
    <div className="rounded" style={{
      border:     "1px solid rgba(251,191,36,0.18)",
      background: "rgba(12,10,4,0.65)",
    }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(251,191,36,0.1)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-bold tracking-wider" style={{ color: "rgba(251,191,36,0.8)" }}>
            RUNTIME SANDBOX SHELL
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{ color: "rgba(251,191,36,0.55)", border: "1px solid rgba(251,191,36,0.2)", background: "rgba(40,32,8,0.1)" }}>
            DESIGN ONLY
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[6px] font-mono" style={{ color: "rgba(120,95,35,0.4)" }}>
            {RUNTIME_SANDBOX_READINESS.overall}% ready
          </span>
          <span className="text-[6px] font-mono" style={{ color: "rgba(120,95,35,0.35)" }}>
            {collapsed ? "▼" : "▲"}
          </span>
        </div>
      </div>

      {!collapsed && (
        <div className="px-2 py-1.5 space-y-2">
          {/* Subtitle + badges */}
          <div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(160,130,60,0.55)" }}>
              Future execution environment. Not configured. No workers can run.
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                { label: "DESIGN ONLY",             color: "rgba(251,191,36,0.6)",   bg: "rgba(40,32,8,0.1)",     border: "rgba(251,191,36,0.2)"   },
                { label: "RUNTIME NOT CONNECTED",   color: "rgba(34,211,238,0.5)",   bg: "rgba(10,30,35,0.06)",   border: "rgba(34,211,238,0.15)"  },
                { label: "NO EXECUTION",             color: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.1)",    border: "rgba(248,113,113,0.18)" },
                { label: "WORKERS LOCKED",           color: "rgba(248,113,113,0.5)",  bg: "rgba(50,10,10,0.08)",   border: "rgba(248,113,113,0.15)" },
                { label: "TOOLS NOT CONNECTED",      color: "rgba(251,191,36,0.5)",   bg: "rgba(40,32,8,0.08)",    border: "rgba(251,191,36,0.15)"  },
              ].map(b => (
                <span key={b.label} className="text-[5px] font-mono px-1 py-px rounded" style={{ color: b.color, background: b.bg, border: `1px solid ${b.border}` }}>
                  {b.label}
                </span>
              ))}
            </div>
          </div>

          {/* Readiness score */}
          <div className="rounded px-2 py-1.5" style={{
            background: "rgba(40,32,8,0.2)",
            border:     "1px solid rgba(251,191,36,0.1)",
          }}>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(120,95,35,0.5)" }}>
              RUNTIME SANDBOX READINESS
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1">
              {[
                { label: "Architecture Defined", pct: RUNTIME_SANDBOX_READINESS.architectureDefined },
                { label: "Worker Queue",          pct: RUNTIME_SANDBOX_READINESS.workerQueue },
                { label: "Task Runner",           pct: RUNTIME_SANDBOX_READINESS.taskRunner },
                { label: "Tool Proxy",            pct: RUNTIME_SANDBOX_READINESS.toolProxy },
                { label: "Human Approval Gate",   pct: RUNTIME_SANDBOX_READINESS.humanApprovalGate },
                { label: "Audit Log",             pct: RUNTIME_SANDBOX_READINESS.auditLog },
                { label: "Kill Switch",           pct: RUNTIME_SANDBOX_READINESS.killSwitch },
                { label: "Dry-Run Preview",       pct: RUNTIME_SANDBOX_READINESS.dryRunPreview },
                { label: "Runtime Permissions",   pct: RUNTIME_SANDBOX_READINESS.runtimePermissions },
              ].map(({ label, pct }) => (
                <div key={label} className="flex items-center justify-between gap-1">
                  <span className="text-[6px] font-mono truncate" style={{ color: "rgba(160,130,60,0.5)" }}>{label}</span>
                  <span className="text-[6px] font-mono flex-shrink-0" style={{ color: pct > 0 ? "rgba(251,191,36,0.65)" : "rgba(100,80,30,0.45)" }}>
                    {pct}%
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 pt-1" style={{ borderTop: "1px solid rgba(251,191,36,0.08)" }}>
              <span className="text-[7px] font-mono font-bold" style={{ color: "rgba(251,191,36,0.7)" }}>
                Overall: {RUNTIME_SANDBOX_READINESS.overall}%
              </span>
              <span className="text-[5px] font-mono" style={{ color: "rgba(248,113,113,0.6)" }}>
                {RUNTIME_SANDBOX_READINESS.status}
              </span>
            </div>
          </div>

          {/* Component grid */}
          <div>
            <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(120,95,35,0.45)" }}>
              SANDBOX COMPONENTS — {RUNTIME_SANDBOX_COMPONENTS.length} DEFINED — NONE ACTIVE
            </div>
            <div className="space-y-0.5">
              {RUNTIME_SANDBOX_COMPONENTS.map(comp => (
                <div key={comp.id} className="rounded overflow-hidden" style={{
                  border:     "1px solid rgba(251,191,36,0.08)",
                  background: "rgba(0,0,0,0.2)",
                }}>
                  {/* Component row */}
                  <button
                    onClick={() => toggleComponent(comp.id)}
                    className="w-full flex items-center gap-1.5 px-1.5 py-1 text-left hover:opacity-90 transition-opacity"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[7px] font-mono font-semibold" style={{ color: "rgba(200,175,100,0.7)" }}>
                          {comp.label}
                        </span>
                        <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                          color:       runtimeStatusColor(comp.status),
                          border:      `1px solid ${runtimeStatusColor(comp.status).replace(/[\d.]+\)$/, "0.2)")}`,
                          background:  runtimeStatusColor(comp.status).replace(/[\d.]+\)$/, "0.04)"),
                        }}>
                          {statusLabel(comp.status)}
                        </span>
                        <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                          color:       riskLevelColor(comp.riskLevel),
                          border:      `1px solid ${riskLevelColor(comp.riskLevel).replace(/[\d.]+\)$/, "0.2)")}`,
                          background:  riskLevelColor(comp.riskLevel).replace(/[\d.]+\)$/, "0.04)"),
                        }}>
                          {comp.riskLevel}
                        </span>
                      </div>
                    </div>
                    <span className="text-[5px] font-mono flex-shrink-0" style={{ color: "rgba(100,80,30,0.4)" }}>
                      {expanded.has(comp.id) ? "▲" : "▼"}
                    </span>
                  </button>
                  {/* Expanded detail */}
                  {expanded.has(comp.id) && (
                    <div className="px-1.5 pb-1.5 space-y-0.5" style={{ borderTop: "1px solid rgba(251,191,36,0.06)" }}>
                      <div className="text-[6px] font-mono mt-1" style={{ color: "rgba(160,130,60,0.55)", lineHeight: "1.4" }}>
                        {comp.purpose}
                      </div>
                      <div className="flex gap-1 flex-wrap mt-0.5">
                        {comp.capabilities.map(cap => (
                          <span key={cap} className="text-[5px] font-mono px-0.5 rounded" style={{
                            color: "rgba(100,160,255,0.5)", border: "1px solid rgba(100,160,255,0.12)", background: "rgba(15,25,50,0.05)",
                          }}>
                            {cap.replace(/_/g, " ")}
                          </span>
                        ))}
                      </div>
                      <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.45)", fontStyle: "italic" }}>
                        ⛔ {comp.blockedReason}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Future buttons */}
          <div className="space-y-1">
            <div className="text-[6px] font-mono" style={{ color: "rgba(80,65,25,0.45)" }}>
              FUTURE CONFIGURATION — ALL LOCKED — EXECUTION GATE MUST BE APPROVED FIRST
            </div>
            <div className="flex flex-col gap-1">
              {FUTURE_BUTTONS.map(btn => (
                <button
                  key={btn.label}
                  disabled
                  className="w-full text-left px-2 py-1 rounded text-[7px] font-mono cursor-not-allowed"
                  style={{
                    opacity:    0.3,
                    background: btn.bg,
                    border:     `1px solid ${btn.border}`,
                    color:      btn.color,
                  }}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
            FUTURE EXECUTION CONTAINER — NOT ACTIVE — NO RUNTIME — NO WORKERS — NO TOOLS — EXECUTION GATE LOCKED
          </div>
        </div>
      )}
    </div>
  );
}

// ── Archive Review Mode ───────────────────────────────────────────

function SnapshotContent({ snap }: { snap: ArchivePipelineSnapshot }) {
  const [showFull, setShowFull] = useState(false);
  const PREVIEW_LEN = 300;
  return (
    <div className="space-y-0.5">
      <div className="flex justify-between items-center">
        <span style={{ color: "rgba(140,160,200,0.45)" }}>Decision</span>
        <span style={{ color: "rgba(74,222,128,0.6)", fontSize: "7px", padding: "0 3px", border: "1px solid rgba(74,222,128,0.15)", borderRadius: "2px", background: "rgba(74,222,128,0.04)" }}>
          {snap.decision}
        </span>
      </div>
      {snap.output ? (
        <div>
          <div style={{ color: "rgba(180,195,220,0.55)", lineHeight: "1.5", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            {showFull ? snap.output : snap.output.slice(0, PREVIEW_LEN)}
            {!showFull && snap.output.length > PREVIEW_LEN ? "…" : ""}
          </div>
          {snap.output.length > PREVIEW_LEN && (
            <button
              onClick={() => setShowFull(v => !v)}
              className="mt-0.5 text-[5px] font-mono hover:opacity-80 transition-opacity"
              style={{ color: "rgba(140,160,220,0.45)", border: "none", background: "none", cursor: "pointer", padding: 0 }}
            >
              {showFull ? "Show less ▲" : `Show full (${snap.output.length.toLocaleString()} chars) ▼`}
            </button>
          )}
        </div>
      ) : (
        <div style={{ color: "rgba(100,120,160,0.4)", fontStyle: "italic" }}>No output recorded</div>
      )}
    </div>
  );
}

function ArchiveReviewModePanel({
  record,
  onClose,
  onFeedEntry,
}: {
  record:      MissionConceptArchiveRecord;
  onClose:     () => void;
  onFeedEntry: (type: string, msg: string) => void;
}) {
  const [expanded,   setExpanded]   = useState<Set<number>>(() => new Set([0]));
  const [copiedFull, setCopiedFull] = useState(false);

  const toggle = (i: number) => setExpanded(prev => {
    const next = new Set(prev); next.has(i) ? next.delete(i) : next.add(i); return next;
  });

  const handleCopyFull = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(record, null, 2));
      setCopiedFull(true);
      setTimeout(() => setCopiedFull(false), 2000);
      onFeedEntry("Human", `Full archive record JSON copied: "${record.conceptName}"`);
    } catch { /* silently fail */ }
  };

  const signOffManifest = (() => {
    if (!record.signOffManifestSnapshot) return null;
    return record.signOffManifestSnapshot as {
      status?: string; completedAt?: string;
      signOffs?: { statement: string; confirmedAt?: string }[];
    };
  })();

  const sections: { title: string; renderContent: () => React.ReactNode }[] = [
    {
      title: "1. Concept Summary",
      renderContent: () => (
        <div className="space-y-0.5">
          {[
            { label: "Name",   value: record.conceptName },
            { label: "Saved",  value: new Date(record.savedAt).toLocaleString() },
            { label: "Stage",  value: record.planningStage.replace(/_/g, " ") },
            { label: "Depts",  value: String(record.departmentDraftsCount) },
          ].map(row => (
            <div key={row.label} className="flex justify-between gap-2">
              <span style={{ color: "rgba(140,160,200,0.45)", flexShrink: 0 }}>{row.label}</span>
              <span style={{ color: "rgba(200,215,240,0.65)", wordBreak: "break-word", textAlign: "right" }}>{row.value}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: "2. Raw Idea",
      renderContent: () => {
        const idea = record.rawIdea as string | undefined;
        if (!idea) return <span style={{ color: "rgba(100,120,160,0.4)", fontStyle: "italic" }}>No raw idea recorded</span>;
        return <div style={{ color: "rgba(180,195,220,0.6)", lineHeight: "1.5", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{idea}</div>;
      },
    },
    {
      title: "3. Readiness Score / Status",
      renderContent: () => (
        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span style={{ color: "rgba(140,160,200,0.45)" }}>Score</span>
            <span style={{ color: record.readinessScore >= 50 ? "rgba(251,191,36,0.7)" : "rgba(248,113,113,0.6)" }}>{record.readinessScore}%</span>
          </div>
          <div className="flex justify-between gap-2">
            <span style={{ color: "rgba(140,160,200,0.45)", flexShrink: 0 }}>Status</span>
            <span style={{ color: "rgba(200,215,240,0.6)", textAlign: "right", wordBreak: "break-word" }}>{record.readinessStatus}</span>
          </div>
        </div>
      ),
    },
    {
      title: "4. Safety Flags",
      renderContent: () => (
        <div className="space-y-0.5">
          {[
            { flag: "executionEnabled",        value: "false" },
            { flag: "toolsConnected",           value: "false" },
            { flag: "workerRuntimeConnected",   value: "false" },
            { flag: "externalActionsEnabled",   value: "false" },
            { flag: "gateStillLocked",          value: "true" },
          ].map(({ flag, value }) => (
            <div key={flag} className="flex justify-between">
              <span style={{ color: "rgba(140,160,200,0.45)" }}>{flag}</span>
              <span style={{ color: "rgba(248,113,113,0.55)" }}>{value}</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: "5. Pipeline Decisions",
      renderContent: () => (
        <div className="space-y-0.5">
          {([
            { label: "Synthesis",          snap: record.synthesisSnapshot },
            { label: "Exec Blueprint",     snap: record.executionBlueprintSnapshot },
            { label: "Task Board",         snap: record.taskBoardSnapshot },
            { label: "Worker Briefs",      snap: record.workerBriefsSnapshot },
            { label: "Tool Access Review", snap: record.toolAccessReviewSnapshot },
            { label: "Gate Review",        snap: record.executionGateReviewSnapshot },
          ] as { label: string; snap: ArchivePipelineSnapshot }[]).map(row => (
            <div key={row.label} className="flex justify-between items-center py-0.5" style={{ borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
              <span style={{ color: "rgba(140,160,200,0.45)" }}>{row.label}</span>
              <span style={{ color: "rgba(74,222,128,0.6)", fontSize: "7px", padding: "0 3px", border: "1px solid rgba(74,222,128,0.15)", borderRadius: "2px", background: "rgba(74,222,128,0.04)" }}>
                {row.snap.decision}
              </span>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: "6. Sign-Off Summary",
      renderContent: () => {
        if (!signOffManifest) return <span style={{ color: "rgba(100,120,160,0.4)", fontStyle: "italic" }}>No sign-off recorded</span>;
        return (
          <div className="space-y-0.5">
            <div className="flex justify-between">
              <span style={{ color: "rgba(140,160,200,0.45)" }}>Status</span>
              <span style={{ color: "rgba(74,222,128,0.65)" }}>{signOffManifest.status}</span>
            </div>
            {signOffManifest.completedAt && (
              <div className="flex justify-between gap-2">
                <span style={{ color: "rgba(140,160,200,0.45)", flexShrink: 0 }}>Completed</span>
                <span style={{ color: "rgba(180,195,220,0.5)", textAlign: "right" }}>{new Date(signOffManifest.completedAt).toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span style={{ color: "rgba(140,160,200,0.45)" }}>Confirmations</span>
              <span style={{ color: "rgba(180,195,220,0.6)" }}>{signOffManifest.signOffs?.length ?? 0}/7</span>
            </div>
          </div>
        );
      },
    },
    {
      title: "7. Synthesis Snapshot",
      renderContent: () => <SnapshotContent snap={record.synthesisSnapshot} />,
    },
    {
      title: "8. Execution Blueprint Snapshot",
      renderContent: () => <SnapshotContent snap={record.executionBlueprintSnapshot} />,
    },
    {
      title: "9. Draft Task Board Snapshot",
      renderContent: () => <SnapshotContent snap={record.taskBoardSnapshot} />,
    },
    {
      title: "10. Worker Briefs Snapshot",
      renderContent: () => <SnapshotContent snap={record.workerBriefsSnapshot} />,
    },
    {
      title: "11. Tool Access Review Snapshot",
      renderContent: () => <SnapshotContent snap={record.toolAccessReviewSnapshot} />,
    },
    {
      title: "12. Gate Review Snapshot",
      renderContent: () => <SnapshotContent snap={record.executionGateReviewSnapshot} />,
    },
  ];

  return (
    <div className="rounded" style={{
      border:     "1px solid rgba(160,120,255,0.22)",
      background: "rgba(8,6,22,0.75)",
    }}>
      {/* Header */}
      <div className="px-2 py-1.5" style={{ borderBottom: "1px solid rgba(160,120,255,0.1)" }}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[8px] font-mono font-bold tracking-wider" style={{ color: "rgba(190,155,255,0.9)" }}>
            ARCHIVE REVIEW MODE
          </span>
          <button
            onClick={onClose}
            className="text-[6px] font-mono px-1.5 py-0.5 rounded hover:opacity-90 transition-opacity"
            style={{ color: "rgba(180,140,255,0.65)", border: "1px solid rgba(160,120,255,0.2)", background: "rgba(80,50,160,0.07)", cursor: "pointer" }}
          >
            ✕ Close
          </button>
        </div>
        <div className="text-[6px] font-mono mb-1" style={{ color: "rgba(140,160,200,0.45)" }}>
          Read-only saved planning run. Does not reopen execution.
        </div>
        <div className="flex flex-wrap gap-1 mb-1">
          {[
            { label: "READ ONLY",                      c: "rgba(140,170,220,0.55)", bg: "rgba(80,120,200,0.05)",  b: "rgba(100,140,200,0.15)" },
            { label: "LOCAL ARCHIVE",                  c: "rgba(140,170,220,0.5)",  bg: "rgba(80,120,200,0.04)",  b: "rgba(100,140,200,0.12)" },
            { label: "NO EXECUTION",                   c: "rgba(248,113,113,0.55)", bg: "rgba(50,10,10,0.1)",     b: "rgba(248,113,113,0.15)" },
            { label: "DOES NOT MODIFY ACTIVE SESSION", c: "rgba(74,222,128,0.45)",  bg: "rgba(10,40,15,0.1)",     b: "rgba(74,222,128,0.12)" },
          ].map(badge => (
            <span key={badge.label} className="text-[5px] font-mono px-1 py-px rounded" style={{ color: badge.c, background: badge.bg, border: `1px solid ${badge.b}` }}>
              {badge.label}
            </span>
          ))}
        </div>
        <div className="text-[7px] font-mono font-semibold truncate" style={{ color: "rgba(210,185,255,0.75)" }}>
          {record.conceptName}
        </div>
        <div className="text-[5px] font-mono mt-0.5" style={{ color: "rgba(120,100,180,0.45)" }}>
          Saved {new Date(record.savedAt).toLocaleDateString()} · {record.readinessScore}% readiness · {record.planningStage.replace(/_/g, " ")}
        </div>
      </div>

      {/* Collapsible sections */}
      <div className="px-2 py-1.5 space-y-0.5">
        {sections.map((sec, i) => (
          <div key={i} className="rounded overflow-hidden" style={{ border: "1px solid rgba(140,100,255,0.09)", background: "rgba(0,0,0,0.18)" }}>
            <button
              onClick={() => toggle(i)}
              className="w-full flex items-center justify-between px-1.5 py-1 text-left hover:opacity-90 transition-opacity"
            >
              <span className="text-[6px] font-mono font-semibold" style={{ color: "rgba(180,155,240,0.7)" }}>{sec.title}</span>
              <span className="text-[5px] font-mono" style={{ color: "rgba(120,90,200,0.45)" }}>{expanded.has(i) ? "▲" : "▼"}</span>
            </button>
            {expanded.has(i) && (
              <div className="px-1.5 pb-1.5 text-[6px] font-mono" style={{ borderTop: "1px solid rgba(140,100,255,0.06)" }}>
                <div className="mt-1">
                  {sec.renderContent()}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Action buttons */}
      <div className="px-2 pb-2 space-y-1">
        <button
          onClick={handleCopyFull}
          className="w-full px-2 py-1 rounded text-[7px] font-mono transition-all hover:opacity-90"
          style={{
            background: copiedFull ? "rgba(74,222,128,0.08)" : "rgba(160,120,255,0.07)",
            border:     `1px solid ${copiedFull ? "rgba(74,222,128,0.25)" : "rgba(160,120,255,0.22)"}`,
            color:      copiedFull ? "rgba(74,222,128,0.85)" : "rgba(180,140,255,0.75)",
            cursor:     "pointer",
          }}
        >
          {copiedFull ? "✓ Copied!" : "Copy Full Archive Record JSON"}
        </button>
        <button
          disabled
          className="w-full px-2 py-1 rounded text-[7px] font-mono cursor-not-allowed"
          style={{
            opacity: 0.3,
            background: "rgba(100,140,200,0.05)",
            border:     "1px solid rgba(100,140,200,0.12)",
            color:      "rgba(140,170,220,0.6)",
          }}
        >
          Compare with Current Session — Coming Next
        </button>
        <button
          disabled
          className="w-full px-2 py-1 rounded text-[7px] font-mono cursor-not-allowed"
          style={{
            opacity: 0.3,
            background: "rgba(50,10,10,0.1)",
            border:     "1px solid rgba(248,113,113,0.12)",
            color:      "rgba(248,113,113,0.55)",
          }}
        >
          Restore as New Draft — Locked
        </button>
      </div>
    </div>
  );
}

// ── Saved Concepts Panel ─────────────────────────────────────────

function SavedConceptsPanel({
  onFeedEntry,
  refreshKey,
  onOpenReview,
  onCloseReview,
  reviewingId,
}: {
  onFeedEntry:   (type: string, msg: string) => void;
  refreshKey?:   number;
  onOpenReview:  (record: MissionConceptArchiveRecord) => void;
  onCloseReview: () => void;
  reviewingId:   string | null;
}) {
  const [records,        setRecords]        = useState<MissionConceptArchiveRecord[]>([]);
  const [expandedId,     setExpandedId]     = useState<string | null>(null);
  const [pendingDelete,  setPendingDelete]  = useState<string | null>(null);
  const [copiedId,       setCopiedId]       = useState<string | null>(null);
  const [collapsed,      setCollapsed]      = useState(false);

  // Load on mount and after any mutation or external refresh signal
  const reload = () => setRecords(loadMissionConceptArchive());
  useEffect(() => { reload(); }, []);
  useEffect(() => { if (refreshKey !== undefined) reload(); }, [refreshKey]);

  const handleDelete = (id: string) => {
    if (pendingDelete === id) {
      deleteMissionConceptArchiveRecord(id);
      setPendingDelete(null);
      if (expandedId === id) setExpandedId(null);
      if (reviewingId === id) onCloseReview();
      reload();
      onFeedEntry("Human", "Archived concept deleted from local archive");
    } else {
      setPendingDelete(id);
    }
  };

  const handleCopyRecord = async (record: MissionConceptArchiveRecord) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(record, null, 2));
      setCopiedId(record.id);
      setTimeout(() => setCopiedId(null), 1800);
      onFeedEntry("Human", `Archive record copied: "${record.conceptName}"`);
    } catch {
      setCopiedId(`${record.id}-fail`);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const stageColor = (stage: string) => {
    if (stage === "SIGNED_OFF") return "rgba(74,222,128,0.65)";
    if (stage === "EXPORTED")   return "rgba(160,120,255,0.65)";
    return "rgba(251,191,36,0.6)";
  };

  return (
    <div className="rounded" style={{
      border:     "1px solid rgba(100,140,200,0.12)",
      background: "rgba(8,12,24,0.5)",
    }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-2 py-1.5 cursor-pointer select-none"
        style={{ borderBottom: collapsed ? "none" : "1px solid rgba(100,140,200,0.07)" }}
        onClick={() => setCollapsed(c => !c)}
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[8px] font-mono font-semibold" style={{ color: "rgba(140,170,220,0.75)" }}>
            SAVED CONCEPTS
          </span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(140,170,220,0.5)", border: "1px solid rgba(100,140,200,0.15)",
            background: "rgba(80,120,200,0.05)",
          }}>LOCAL ONLY</span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(140,170,220,0.45)", border: "1px solid rgba(100,140,200,0.12)",
            background: "rgba(80,120,200,0.04)",
          }}>READ ONLY</span>
          <span className="text-[6px] font-mono px-1 rounded" style={{
            color: "rgba(248,113,113,0.55)", border: "1px solid rgba(248,113,113,0.15)",
            background: "rgba(50,10,10,0.1)",
          }}>NO EXECUTION</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[6px] font-mono" style={{ color: "rgba(100,130,180,0.4)" }}>
            {records.length} saved
          </span>
          <span className="text-[6px] font-mono" style={{ color: "rgba(100,130,180,0.35)" }}>
            {collapsed ? "▼" : "▲"}
          </span>
        </div>
      </div>

      {!collapsed && (
        <div className="px-2 py-1.5 space-y-1.5">
          <div className="text-[6px] font-mono" style={{ color: "rgba(120,150,200,0.4)" }}>
            Local archive only. Read-only review. No execution.
          </div>

          {records.length === 0 ? (
            <div className="text-[6px] font-mono py-2 text-center" style={{ color: "rgba(100,120,160,0.35)" }}>
              No archived concepts yet — complete the planning sign-off flow and click "Save Concept to Archive"
            </div>
          ) : (
            <div className="space-y-1.5">
              {records.map(r => (
                <div key={r.id} className="rounded" style={{
                  border:     "1px solid rgba(100,140,200,0.1)",
                  background: "rgba(0,0,0,0.2)",
                }}>
                  {/* Card header */}
                  <div className="flex items-center justify-between px-1.5 py-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[7px] font-mono font-semibold truncate max-w-[120px]"
                        style={{ color: "rgba(200,215,240,0.7)" }}>
                        {r.conceptName}
                      </span>
                      <span className="text-[5px] font-mono px-0.5 rounded flex-shrink-0" style={{
                        color: stageColor(r.planningStage),
                        border: `1px solid ${stageColor(r.planningStage).replace("0.65","0.2")}`,
                        background: stageColor(r.planningStage).replace("0.65","0.05"),
                      }}>{r.planningStage.replace("_"," ")}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="text-[5px] font-mono" style={{ color: "rgba(100,120,160,0.45)" }}>
                        {r.readinessScore}%
                      </span>
                      <span className="text-[5px] font-mono" style={{ color: "rgba(100,120,160,0.35)" }}>
                        {new Date(r.savedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-1 px-1.5 pb-1 flex-wrap">
                    <button
                      onClick={() => setExpandedId(expandedId === r.id ? null : r.id)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{
                        background: "rgba(100,140,200,0.06)",
                        border:     "1px solid rgba(100,140,200,0.15)",
                        color:      "rgba(140,170,220,0.7)",
                      }}>
                      {expandedId === r.id ? "▲ Close Summary" : "▼ View Summary"}
                    </button>
                    {reviewingId === r.id ? (
                      <button
                        onClick={() => onCloseReview()}
                        className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                        style={{
                          background: "rgba(160,120,255,0.1)",
                          border:     "1px solid rgba(160,120,255,0.3)",
                          color:      "rgba(200,170,255,0.85)",
                        }}>
                        ✕ Close Review
                      </button>
                    ) : (
                      <button
                        onClick={() => onOpenReview(r)}
                        className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                        style={{
                          background: "rgba(160,120,255,0.06)",
                          border:     "1px solid rgba(160,120,255,0.2)",
                          color:      "rgba(180,140,255,0.7)",
                        }}>
                        ⬡ Open Review Mode
                      </button>
                    )}
                    <button
                      onClick={() => handleCopyRecord(r)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity"
                      style={{
                        background: "rgba(160,120,255,0.05)",
                        border:     "1px solid rgba(160,120,255,0.15)",
                        color:      copiedId === r.id ? "rgba(74,222,128,0.8)" : copiedId === `${r.id}-fail` ? "rgba(248,113,113,0.7)" : "rgba(160,120,255,0.65)",
                      }}>
                      {copiedId === r.id ? "✓ Copied!" : copiedId === `${r.id}-fail` ? "Failed" : "Copy JSON"}
                    </button>
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-[6px] font-mono py-0.5 px-1.5 rounded hover:opacity-90 transition-opacity ml-auto"
                      style={{
                        background: pendingDelete === r.id ? "rgba(248,113,113,0.1)" : "rgba(248,113,113,0.04)",
                        border:     "1px solid rgba(248,113,113,0.2)",
                        color:      "rgba(248,113,113,0.65)",
                      }}>
                      {pendingDelete === r.id ? "Confirm Delete" : "Delete"}
                    </button>
                    {pendingDelete === r.id && (
                      <button
                        onClick={() => setPendingDelete(null)}
                        className="text-[6px] font-mono py-0.5 px-1 rounded opacity-60 hover:opacity-90 transition-opacity"
                        style={{ color: "rgba(140,170,220,0.5)", border: "1px solid rgba(100,140,200,0.12)" }}>
                        Cancel
                      </button>
                    )}
                  </div>

                  {/* Expanded summary */}
                  {expandedId === r.id && (
                    <div className="px-1.5 pb-1.5 space-y-1" style={{
                      borderTop: "1px solid rgba(100,140,200,0.07)",
                    }}>
                      <div className="text-[5px] font-mono mt-1 mb-0.5" style={{
                        color: "rgba(248,113,113,0.45)",
                      }}>
                        READ-ONLY ARCHIVE VIEW — DOES NOT REOPEN EXECUTION
                      </div>

                      {/* Meta */}
                      {[
                        { label: "Concept Name",      value: r.conceptName },
                        { label: "Saved At",          value: new Date(r.savedAt).toLocaleString() },
                        { label: "Readiness Score",   value: `${r.readinessScore}%` },
                        { label: "Readiness Status",  value: r.readinessStatus },
                        { label: "Planning Stage",    value: r.planningStage },
                        { label: "Dept Drafts",       value: String(r.departmentDraftsCount) },
                        { label: "executionEnabled",  value: "false" },
                        { label: "toolsConnected",    value: "false" },
                        { label: "gateStillLocked",   value: "true" },
                      ].map(row => (
                        <div key={row.label} className="flex items-center justify-between">
                          <span className="text-[6px] font-mono" style={{ color: "rgba(160,180,220,0.4)" }}>{row.label}</span>
                          <span className="text-[6px] font-mono" style={{
                            color: row.value === "false" || row.value.includes("NOT READY")
                              ? "rgba(248,113,113,0.55)"
                              : row.value === "true"
                                ? "rgba(248,113,113,0.55)"
                                : "rgba(200,215,240,0.6)",
                          }}>{row.value}</span>
                        </div>
                      ))}

                      {/* Raw idea */}
                      {(() => {
                        const idea = r.rawIdea as string | undefined;
                        if (!idea) return null;
                        return (
                          <div>
                            <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(100,120,160,0.35)" }}>RAW IDEA</div>
                            <div className="text-[6px] font-mono" style={{ color: "rgba(180,195,220,0.5)", lineHeight: "1.4" }}>
                              {idea.slice(0, 200)}{idea.length > 200 ? "…" : ""}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Pipeline decisions */}
                      <div>
                        <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(100,120,160,0.35)" }}>PIPELINE DECISIONS</div>
                        {[
                          { label: "Synthesis",          snap: r.synthesisSnapshot },
                          { label: "Exec Blueprint",     snap: r.executionBlueprintSnapshot },
                          { label: "Task Board",         snap: r.taskBoardSnapshot },
                          { label: "Worker Briefs",      snap: r.workerBriefsSnapshot },
                          { label: "Tool Access Review", snap: r.toolAccessReviewSnapshot },
                          { label: "Gate Review",        snap: r.executionGateReviewSnapshot },
                        ].map(row => (
                          <div key={row.label} className="flex items-center justify-between py-0.5"
                            style={{ borderBottom: "1px solid rgba(255,255,255,0.02)" }}>
                            <span className="text-[6px] font-mono" style={{ color: "rgba(160,180,220,0.4)" }}>{row.label}</span>
                            <span className="text-[5px] font-mono px-0.5 rounded" style={{
                              color: "rgba(74,222,128,0.6)", border: "1px solid rgba(74,222,128,0.15)",
                              background: "rgba(74,222,128,0.04)",
                            }}>{row.snap.decision}</span>
                          </div>
                        ))}
                      </div>

                      {/* Sign-off summary */}
                      {(() => {
                        if (!r.signOffManifestSnapshot) return null;
                        const m = r.signOffManifestSnapshot as { status?: string; completedAt?: string; signOffs?: { statement: string }[] };
                        return (
                          <div>
                            <div className="text-[5px] font-mono mb-0.5" style={{ color: "rgba(100,120,160,0.35)" }}>SIGN-OFF</div>
                            <div className="text-[6px] font-mono" style={{ color: "rgba(74,222,128,0.55)" }}>
                              {m.status} — {m.signOffs?.length ?? 0}/7 confirmations
                            </div>
                            {m.completedAt && (
                              <div className="text-[5px] font-mono" style={{ color: "rgba(140,160,200,0.35)" }}>
                                {new Date(m.completedAt).toLocaleString()}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.3)" }}>
            LOCAL ARCHIVE — localStorage only — max 25 records — no execution — no sync
          </div>
        </div>
      )}
    </div>
  );
}

// ── Blueprint Department Dry-Run Panel ───────────────────────────

function BlueprintDepartmentDryRunPanel({
  blueprint,
  onFeedEntry,
  onDismiss,
}: {
  blueprint:   BusinessConceptBlueprint;
  onFeedEntry: (type: string, msg: string) => void;
  onDismiss:   () => void;
}) {
  const [previews,  setPreviews]  = useState<BlueprintDeptPreview[]>([]);
  const [running,   setRunning]   = useState(false);
  const [expanded,  setExpanded]  = useState<Set<number>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);

  const doneCount      = previews.filter(p => p.status === "DONE" || p.status === "FAILED").length;
  const cancelledCount = previews.filter(p => p.status === "CANCELLED").length;
  const totalCount     = previews.length;
  const allDone        = totalCount > 0 && doneCount === totalCount && !running;
  const hasPreviews    = totalCount > 0;
  const canStart       = !running && !hasPreviews;

  const toggleExpanded = (idx: number) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  const setDeptReview = (idx: number, state: DryRunReviewState) => {
    setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, review: state } : p));
  };

  const handleCancel = () => { abortRef.current?.abort(); };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPreviews([]);
    setRunning(false);
    setExpanded(new Set());
  };

  const handleStart = async () => {
    if (!canStart) return;

    const initial: BlueprintDeptPreview[] = blueprint.recommendedDepartments.map(dept => ({
      dept,
      output: "", status: "PENDING", provider: "unknown", model: "unknown",
      simulated: false, review: "NOT_REVIEWED",
    }));

    setPreviews(initial);
    setExpanded(new Set(blueprint.recommendedDepartments.map((_, i) => i)));
    setRunning(true);
    onFeedEntry("Blueprint", `Department dry-run started for "${blueprint.conceptName}"`);

    const abort = new AbortController();
    abortRef.current = abort;

    let failedCount = 0;
    let cancelled   = false;

    try {
      for (let idx = 0; idx < initial.length; idx++) {
        if (abort.signal.aborted) {
          setPreviews(prev => prev.map((p, i) => i >= idx ? { ...p, status: "CANCELLED" } : p));
          cancelled = true;
          break;
        }

        const { dept } = initial[idx];
        const worker   = WORKER_REGISTRY.find(w => w.id === dept.workerId) ?? WORKER_REGISTRY[0];
        setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, status: "STREAMING" } : p));

        let workerDone     = false;
        let accumulated    = "";
        let currentEvent   = "";
        let finalProvider  = "unknown";
        let finalModel     = "unknown";
        let finalSimulated = false;

        const missionDesc = buildDeptMissionDesc(blueprint, dept);

        try {
          const res = await fetch("/api/atlas/worker-preview", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({
              missionName: blueprint.conceptName,
              missionDesc,
              workerName:  worker.name,
              workerRole:  worker.role,
              brainPrompt: buildWorkerBrainPrompt(worker),
              stream:      true,
            }),
            signal: abort.signal,
          });

          if (!res.ok || !res.body) {
            const err = await res.json().catch(() => ({})) as { error?: string };
            throw new Error(err.error ?? `HTTP ${res.status}`);
          }

          const reader  = res.body.getReader();
          const decoder = new TextDecoder();
          let   buffer  = "";

          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const line of lines) {
                if (line.startsWith("event: ")) {
                  currentEvent = line.slice(7).trim();
                } else if (line.startsWith("data: ")) {
                  const data = line.slice(6).trim();
                  if (!data) continue;
                  try {
                    const json = JSON.parse(data) as Record<string, unknown>;
                    if (currentEvent === "meta") {
                      finalProvider  = String(json.provider ?? "unknown");
                      finalModel     = String(json.model ?? "unknown");
                      finalSimulated = json.simulated === true;
                      setPreviews(prev => prev.map((p, i) => i === idx
                        ? { ...p, provider: finalProvider, model: finalModel, simulated: finalSimulated }
                        : p
                      ));
                    } else if (currentEvent === "chunk") {
                      accumulated += String(json.text ?? "");
                      const acc = accumulated;
                      setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, output: acc } : p));
                    } else if (currentEvent === "done") {
                      if (typeof json.finalText === "string") accumulated = json.finalText;
                      const finalProv = String(json.provider ?? finalProvider);
                      const finalMod  = String(json.model  ?? finalModel);
                      const finalSim  = json.simulated === true;
                      setPreviews(prev => prev.map((p, i) => i === idx
                        ? { ...p, output: accumulated, provider: finalProv, model: finalMod, simulated: finalSim, status: "DONE" }
                        : p
                      ));
                      workerDone = true;
                      onFeedEntry("Blueprint", `Department draft generated for ${worker.name} — no execution performed`);
                    } else if (currentEvent === "error") {
                      throw new Error(String(json.message ?? "Stream error"));
                    }
                  } catch (e) {
                    if (currentEvent === "error") throw e;
                  }
                } else if (line === "") {
                  currentEvent = "";
                }
              }
            }
          } finally {
            reader.releaseLock();
          }

          if (!workerDone && !abort.signal.aborted) {
            setPreviews(prev => prev.map((p, i) => i === idx && p.status === "STREAMING"
              ? { ...p, status: "FAILED", error: "Incomplete stream" }
              : p
            ));
            failedCount++;
          }

        } catch (e) {
          if (e instanceof Error && e.name === "AbortError") {
            setPreviews(prev => prev.map((p, i) => i >= idx ? { ...p, status: "CANCELLED" } : p));
            cancelled = true;
            break;
          }
          const msg = e instanceof Error ? e.message : "Unknown error";
          setPreviews(prev => prev.map((p, i) => i === idx ? { ...p, status: "FAILED", error: msg } : p));
          failedCount++;
        }
      }

      if (cancelled) {
        onFeedEntry("Blueprint", "Department dry-run cancelled");
      } else if (failedCount > 0) {
        onFeedEntry("Blueprint", `Department dry-run completed — ${failedCount} draft${failedCount !== 1 ? "s" : ""} failed — no execution performed`);
      } else {
        onFeedEntry("Blueprint", "Department dry-run completed — ready for Atlas synthesis");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="rounded space-y-1.5"
      style={{
        background: "rgba(16,20,44,0.7)",
        border:     "1px solid rgba(34,211,238,0.12)",
        padding:    "10px",
      }}>

      {/* Header */}
      <div className="flex items-center gap-2">
        <Network className="w-3.5 h-3.5 shrink-0" style={{ color: "rgba(34,211,238,0.55)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(34,211,238,0.7)" }}>
          Department Dry-Run
        </span>
        <span className="text-[7px] font-mono px-1 py-0 rounded shrink-0"
          style={{
            background: "rgba(248,113,113,0.06)",
            border:     "1px solid rgba(248,113,113,0.18)",
            color:      "rgba(248,113,113,0.45)",
          }}>
          NO EXECUTION
        </span>
        <button
          onClick={onDismiss}
          disabled={running}
          className="ml-auto text-[8px] font-mono px-1 py-0 rounded opacity-40 hover:opacity-80 disabled:opacity-20 transition-opacity"
          style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          title="Dismiss panel"
        >
          ✕
        </button>
      </div>

      {/* Concept identity */}
      <div className="px-2 py-1 rounded"
        style={{
          background: "rgba(10,14,38,0.6)",
          border:     "1px solid rgba(34,211,238,0.12)",
        }}>
        <span className="text-[9px] font-mono font-bold" style={{ color: "rgba(34,211,238,0.65)" }}>
          {blueprint.conceptName}
        </span>
        <span className="ml-2 text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
          {blueprint.recommendedDepartments.length} departments queued
        </span>
      </div>

      {/* Start / Cancel / Clear */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleStart}
          disabled={!canStart}
          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded text-[9px] font-mono font-bold transition-opacity disabled:opacity-30"
          style={{
            background: "rgba(34,211,238,0.08)",
            border:     "1px solid rgba(34,211,238,0.25)",
            color:      "rgba(34,211,238,0.85)",
          }}
        >
          {running ? (
            <>
              <Activity className="w-3 h-3 animate-pulse" />
              Running departments…
            </>
          ) : (
            <>
              <ChevronRight className="w-3 h-3" />
              Run Department Dry-Run
            </>
          )}
        </button>
        {running && (
          <button
            onClick={handleCancel}
            className="text-[8px] font-mono px-2 py-1.5 rounded transition-opacity hover:opacity-90"
            style={{
              background: "rgba(248,113,113,0.07)",
              border:     "1px solid rgba(248,113,113,0.2)",
              color:      "rgba(248,113,113,0.7)",
            }}
          >
            Cancel
          </button>
        )}
        {hasPreviews && !running && (
          <button
            onClick={handleClear}
            className="text-[8px] font-mono px-1.5 py-1.5 rounded opacity-40 hover:opacity-80 transition-opacity"
            style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.2)" }}
          >
            CLR
          </button>
        )}
      </div>

      {/* Progress */}
      {hasPreviews && (
        <div className="flex items-center gap-2 text-[7px] font-mono"
          style={{ color: "rgba(100,130,180,0.6)" }}>
          <span>
            {doneCount} of {totalCount} department draft{totalCount !== 1 ? "s" : ""} generated
          </span>
          {cancelledCount > 0 && (
            <span style={{ color: "rgba(248,113,113,0.5)" }}>
              · {cancelledCount} cancelled
            </span>
          )}
          <span className="ml-auto" style={{ color: "rgba(248,113,113,0.4)" }}>
            DRAFT ONLY
          </span>
        </div>
      )}

      {/* Department preview cards */}
      {previews.map((p, idx) => {
        const wc         = WORKER_REGISTRY.find(w => w.id === p.dept.workerId)?.color ?? "#64a0ff";
        const isOpen     = expanded.has(idx);
        const isStreaming = p.status === "STREAMING";
        const statusColor = p.status === "DONE"      ? "rgba(74,222,128,0.7)"
          : p.status === "STREAMING" ? "rgba(96,165,250,0.8)"
          : p.status === "FAILED"    ? "rgba(248,113,113,0.7)"
          : p.status === "CANCELLED" ? "rgba(100,120,160,0.5)"
          : "rgba(100,120,160,0.4)";

        return (
          <div key={idx} className="rounded overflow-hidden"
            style={{ border: `1px solid ${wc}28` }}>

            {/* Card header */}
            <button
              className="w-full flex items-center gap-1.5 px-2 py-1 text-left"
              style={{ background: "rgba(14,18,40,0.8)" }}
              onClick={() => toggleExpanded(idx)}
            >
              <span className="text-[8px] font-mono font-bold shrink-0"
                style={{ color: wc }}>
                {p.dept.workerName}
              </span>
              <span className="text-[7px] font-mono truncate flex-1"
                style={{ color: "rgba(100,130,180,0.45)" }}>
                {p.dept.department}
              </span>
              <span className="text-[6px] font-mono px-1 py-0 rounded shrink-0"
                style={{ color: statusColor, border: `1px solid ${statusColor}44` }}>
                {p.status === "STREAMING" ? "STREAMING" : p.status}
              </span>
              {isStreaming && (
                <Activity className="w-2.5 h-2.5 animate-pulse shrink-0"
                  style={{ color: "rgba(96,165,250,0.7)" }} />
              )}
              <ChevronRight
                className={`w-3 h-3 shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`}
                style={{ color: "rgba(80,110,170,0.5)" }}
              />
            </button>

            {/* Card body */}
            {isOpen && (
              <>
                <div className="px-2 py-2"
                  style={{ background: "rgba(12,16,36,0.6)", borderTop: `1px solid ${wc}18` }}>
                  {p.status === "FAILED" ? (
                    <span className="text-[8px] font-mono" style={{ color: "rgba(248,113,113,0.7)" }}>
                      Error: {p.error ?? "Unknown error"}
                    </span>
                  ) : p.status === "CANCELLED" ? (
                    <span className="text-[8px] font-mono" style={{ color: "rgba(100,120,160,0.5)" }}>
                      Cancelled before draft was generated.
                    </span>
                  ) : p.status === "PENDING" ? (
                    <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.4)" }}>
                      Queued — waiting for earlier departments.
                    </span>
                  ) : (
                    <pre className="text-[8px] font-mono whitespace-pre-wrap leading-relaxed"
                      style={{ color: "rgba(175,205,255,0.8)" }}>
                      {p.output}{isStreaming
                        ? <span style={{ color: "rgba(96,165,250,0.9)" }}>▌</span>
                        : ""}
                    </pre>
                  )}
                </div>

                {/* Card footer */}
                <div className="flex items-center gap-2 px-2 py-1"
                  style={{ background: "rgba(14,18,40,0.7)", borderTop: `1px solid ${wc}10` }}>
                  <span className="text-[6px] font-mono font-bold"
                    style={{ color: "rgba(248,113,113,0.5)" }}>
                    DRAFT ONLY — NOT EXECUTED
                  </span>
                  {p.simulated && (
                    <span className="text-[6px] font-mono" style={{ color: "rgba(251,191,36,0.4)" }}>
                      SIMULATED
                    </span>
                  )}
                  {p.status === "DONE" && !p.simulated && (
                    <span className="text-[6px] font-mono" style={{ color: "rgba(80,100,150,0.4)" }}>
                      {p.provider}/{p.model}
                    </span>
                  )}
                </div>

                {/* Review state — only when DONE */}
                {p.status === "DONE" && (
                  <div className="px-2 py-1.5"
                    style={{
                      background: "rgba(14,18,42,0.8)",
                      borderTop:  `1px solid ${REVIEW_META[p.review].borderColor}`,
                    }}>
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[7px] font-mono"
                        style={{ color: REVIEW_META[p.review].color }}>
                        {REVIEW_META[p.review].label}
                      </span>
                      <div className="ml-auto flex gap-1 shrink-0">
                        {p.review !== "REVIEWED" && (
                          <button
                            onClick={() => setDeptReview(idx, "REVIEWED")}
                            className="text-[6px] font-mono px-1.5 py-0.5 rounded opacity-70 hover:opacity-100"
                            style={{
                              background: "rgba(74,222,128,0.07)",
                              border:     "1px solid rgba(74,222,128,0.25)",
                              color:      "rgba(74,222,128,0.8)",
                            }}>
                            ✓ Reviewed
                          </button>
                        )}
                        {p.review !== "NEEDS_REVISION" && (
                          <button
                            onClick={() => setDeptReview(idx, "NEEDS_REVISION")}
                            className="text-[6px] font-mono px-1.5 py-0.5 rounded opacity-70 hover:opacity-100"
                            style={{
                              background: "rgba(251,191,36,0.07)",
                              border:     "1px solid rgba(251,191,36,0.25)",
                              color:      "rgba(251,191,36,0.8)",
                            }}>
                            ↻ Needs Revision
                          </button>
                        )}
                        {p.review !== "NOT_REVIEWED" && (
                          <button
                            onClick={() => setDeptReview(idx, "NOT_REVIEWED")}
                            className="text-[6px] font-mono px-0.5 py-0.5 rounded opacity-50 hover:opacity-80"
                            style={{
                              color:  "rgba(140,185,255,0.7)",
                              border: "1px solid rgba(80,120,200,0.2)",
                            }}>
                            CLR
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="text-[6px] font-mono mt-0.5"
                      style={{ color: "rgba(70,90,140,0.4)" }}>
                      Saving dept analysis to history — coming in a later step
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}

      {/* Atlas Synthesis Decision Report */}
      {allDone && (
        <AtlasSynthesisSection
          blueprint={blueprint}
          previews={previews}
          onFeedEntry={onFeedEntry}
        />
      )}

      <div className="text-[7px] font-mono"
        style={{ color: "rgba(70,90,140,0.35)" }}>
        Dry-run only — no execution, no tools, no external side effects
      </div>
    </div>
  );
}

// ── Review History Panel ────────────────────────────────────────

function ReviewHistoryPanel({
  demoMode,
  refreshTrigger,
  onFeedEntry,
}: {
  demoMode:       boolean;
  refreshTrigger: number;
  onFeedEntry:    (type: string, msg: string) => void;
}) {
  const [reviews,  setReviews]  = useState<DryRunReviewRow[] | null>(null);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  const fetchReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/atlas/dry-run-reviews?limit=20");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { reviews: DryRunReviewRow[] };
      setReviews(data.reviews);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Unknown error";
      setError(msg);
      onFeedEntry("System", `Review history fetch failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [onFeedEntry]);

  useEffect(() => {
    if (!demoMode) fetchReviews();
  }, [demoMode, fetchReviews, refreshTrigger]);

  const toggleExpand = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const stateColor = (s: string) =>
    s === "REVIEWED" ? "rgba(74,222,128,0.75)" : "rgba(248,113,113,0.65)";
  const stateBg = (s: string) =>
    s === "REVIEWED" ? "rgba(74,222,128,0.07)" : "rgba(248,113,113,0.07)";
  const stateBorder = (s: string) =>
    s === "REVIEWED" ? "rgba(74,222,128,0.22)" : "rgba(248,113,113,0.22)";

  // Find worker color from registry
  const workerColor = (wid: string) =>
    WORKER_REGISTRY.find(w => w.id === wid)?.color ?? "rgba(100,160,255,0.6)";

  return (
    <div className="rounded space-y-1.5"
      style={{
        background: "rgba(16,20,44,0.7)",
        border:     "1px solid rgba(100,160,255,0.10)",
        padding:    "10px",
      }}>

      {/* Section header */}
      <div className="flex items-center gap-2">
        <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: "rgba(100,160,255,0.5)" }} />
        <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
          style={{ color: "rgba(120,155,210,0.7)" }}>
          Review History
        </span>
        {reviews !== null && reviews.length > 0 && (
          <span className="text-[7px] font-mono px-1 py-0 rounded"
            style={{
              background: "rgba(100,160,255,0.07)",
              border:     "1px solid rgba(100,160,255,0.18)",
              color:      "rgba(100,160,255,0.5)",
            }}>
            {reviews.length}
          </span>
        )}
        <span className="text-[7px] font-mono px-1 py-0 rounded ml-1"
          style={{
            background: "rgba(74,222,128,0.05)",
            border:     "1px solid rgba(74,222,128,0.15)",
            color:      "rgba(74,222,128,0.4)",
          }}>
          LOCAL SQLITE
        </span>
        <button
          onClick={fetchReviews}
          disabled={loading || demoMode}
          className="ml-auto text-[7px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-80 disabled:opacity-30"
          style={{
            color:  "rgba(100,160,255,0.65)",
            border: "1px solid rgba(60,80,130,0.35)",
          }}>
          {loading ? "…" : "↻"}
        </button>
      </div>

      {demoMode ? (
        <div className="text-[8px] font-mono py-1" style={{ color: "rgba(80,100,150,0.5)" }}>
          Review history is disabled in demo mode — live mode only.
        </div>
      ) : loading && reviews === null ? (
        <div className="flex items-center gap-2 py-1">
          <Activity className="w-3 h-3 animate-pulse" style={{ color: "rgba(100,160,255,0.4)" }} />
          <span className="text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
            Loading history…
          </span>
        </div>
      ) : error ? (
        <div className="text-[8px] font-mono py-1" style={{ color: "rgba(248,113,113,0.55)" }}>
          Error: {error}
        </div>
      ) : !reviews || reviews.length === 0 ? (
        <div className="text-[8px] font-mono py-1" style={{ color: "rgba(70,90,140,0.45)" }}>
          No reviews saved yet — generate a dry-run draft and save it to history.
        </div>
      ) : (
        <div className="space-y-1.5">
          {reviews.map(r => {
            const isExpanded = expanded.has(r.id);
            const wColor = workerColor(r.worker_id);
            const sDate  = new Date(r.created_at).toLocaleString(undefined, {
              month: "short", day: "numeric",
              hour:  "2-digit", minute: "2-digit",
            });
            return (
              <div key={r.id} className="rounded overflow-hidden"
                style={{ border: `1px solid ${stateBorder(r.review_state)}` }}>

                {/* Row header — always visible */}
                <div
                  className="flex items-center gap-2 px-2 py-1.5 cursor-pointer"
                  style={{ background: `${stateBg(r.review_state)}` }}
                  onClick={() => toggleExpand(r.id)}
                >
                  {/* Worker dot + name */}
                  <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: wColor }} />
                  <span className="text-[8px] font-mono font-bold shrink-0"
                    style={{ color: wColor }}>
                    {r.worker_name}
                  </span>
                  <span className="text-[7px] font-mono truncate flex-1 min-w-0"
                    style={{ color: "rgba(120,150,200,0.6)" }}>
                    {r.mission_name.length > 28 ? r.mission_name.slice(0, 28) + "…" : r.mission_name}
                  </span>

                  {/* State badge */}
                  <span className="text-[6px] font-mono font-bold px-1 py-0.5 rounded shrink-0"
                    style={{
                      background: stateBg(r.review_state),
                      border:     `1px solid ${stateBorder(r.review_state)}`,
                      color:      stateColor(r.review_state),
                    }}>
                    {r.review_state === "REVIEWED" ? "✓ REVIEWED" : "↻ REVISION"}
                  </span>

                  {r.simulated && (
                    <span className="text-[6px] font-mono shrink-0"
                      style={{ color: "rgba(251,191,36,0.45)" }}>
                      SIM
                    </span>
                  )}

                  <ChevronRight
                    className="w-2.5 h-2.5 shrink-0 transition-transform duration-150"
                    style={{
                      color:     "rgba(80,100,150,0.4)",
                      transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                    }}
                  />
                </div>

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="px-2 py-2 space-y-2"
                    style={{ background: "rgba(10,14,32,0.7)", borderTop: "1px solid rgba(40,55,100,0.3)" }}>

                    {/* Meta row */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[6px] font-mono" style={{ color: "rgba(70,90,140,0.55)" }}>
                        {sDate}
                      </span>
                      {r.provider !== "unknown" && (
                        <span className="text-[6px] font-mono px-1 rounded"
                          style={{ background: "rgba(96,165,250,0.07)", border: "1px solid rgba(96,165,250,0.18)", color: "rgba(147,197,253,0.6)" }}>
                          {r.provider} / {r.model.length > 22 ? r.model.slice(0, 22) + "…" : r.model}
                        </span>
                      )}
                      <span className="text-[6px] font-mono" style={{ color: "rgba(248,113,113,0.35)" }}>
                        DRAFT ONLY — NOT EXECUTED
                      </span>
                    </div>

                    {/* Review note */}
                    {r.review_note.trim() && (
                      <div className="space-y-0.5">
                        <div className="text-[6px] font-mono uppercase tracking-widest"
                          style={{ color: "rgba(70,90,140,0.45)" }}>Review Note</div>
                        <p className="text-[8px] font-mono leading-relaxed"
                          style={{ color: "rgba(160,185,235,0.7)" }}>
                          {r.review_note}
                        </p>
                      </div>
                    )}

                    {/* Draft text */}
                    <div className="space-y-0.5">
                      <div className="text-[6px] font-mono uppercase tracking-widest"
                        style={{ color: "rgba(70,90,140,0.45)" }}>Draft Text</div>
                      <pre className="text-[7px] font-mono whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto"
                        style={{ color: "rgba(155,185,235,0.65)" }}>
                        {r.draft_text}
                      </pre>
                    </div>

                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ReadinessBar({ label, pct, index, onUpdate }: {
  label: string; pct: number; index: number; onUpdate: (n: number) => void;
}) {
  const [width, setWidth]     = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft]     = useState("");
  const inputRef              = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setWidth(pct), 200 + index * 150);
    return () => clearTimeout(t);
  }, [pct, index]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => { setDraft(String(pct)); setEditing(true); };

  const commitEdit = () => {
    const raw = draft.trim();
    if (raw !== "") {
      const val = Math.round(Math.max(0, Math.min(100, Number(raw))));
      if (!isNaN(val)) onUpdate(val);
    }
    setEditing(false);
  };

  const color = pct >= 70 ? "#4ade80" : pct >= 45 ? "#60a5fa" : pct >= 25 ? "#fbbf24" : "#f87171";

  return (
    <div className="space-y-1">
      <div className="flex justify-between items-center">
        <span className="text-[10px] font-mono" style={{ color: "rgba(140,170,220,0.75)" }}>{label}</span>
        {editing ? (
          <input
            ref={inputRef}
            type="number"
            min={0}
            max={100}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter")  commitEdit();
              if (e.key === "Escape") setEditing(false);
            }}
            className="w-[38px] text-right bg-transparent outline-none border-b font-mono text-[10px] font-bold"
            style={{ color, borderColor: `${color}55`, fontFamily: "'JetBrains Mono', monospace" }}
          />
        ) : (
          <span
            className="text-[10px] font-mono font-bold cursor-pointer hover:opacity-60 transition-opacity"
            style={{ color }}
            onClick={startEdit}
            title="Click to edit"
          >
            {pct}%
          </span>
        )}
      </div>
      <div className="h-1.5 rounded-full" style={{ background: "rgba(40,50,80,0.8)" }}>
        <div
          className="h-full rounded-full transition-all duration-1000 ease-out"
          style={{
            width: `${width}%`,
            background: `linear-gradient(90deg, ${color}88, ${color})`,
            boxShadow: `0 0 6px ${color}66`,
          }}
        />
      </div>
    </div>
  );
}

function SystemMetric({ icon: Icon, label, value, sub, color }: {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string; value: string; sub: string; color: string;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 rounded"
      style={{ background: "rgba(20,28,55,0.6)", border: "1px solid rgba(50,65,110,0.4)" }}>
      <div className="p-1.5 rounded" style={{ background: `${color}18`, border: `1px solid ${color}28` }}>
        <Icon className="w-3 h-3" style={{ color }} />
      </div>
      <div>
        <div className="text-[10px]" style={{ color: "rgba(100,130,190,0.7)" }}>{label}</div>
        <div className="text-sm font-mono font-bold" style={{ color: "rgba(200,220,255,0.9)" }}>{value}</div>
      </div>
      <div className="ml-auto text-[9px] font-mono" style={{ color: "rgba(80,110,170,0.6)" }}>{sub}</div>
    </div>
  );
}

function WaveformBar({ className, height }: { className: string; height: string }) {
  return (
    <div
      className={`w-1 rounded-full ${className}`}
      style={{ height, background: "rgba(100,160,255,0.6)", alignSelf: "center" }}
    />
  );
}

function ThoughtTicker({ processingLine }: { processingLine?: string | null }) {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % THOUGHT_STREAM.length), 4000);
    return () => clearInterval(t);
  }, []);

  const text = processingLine ?? THOUGHT_STREAM[line];
  const key  = processingLine ? "processing" : String(line);

  return (
    <div className="flex items-start gap-2 overflow-hidden">
      <span className="font-mono text-[10px] shrink-0 mt-0.5" style={{ color: "rgba(80,140,255,0.7)" }}>AI›</span>
      <span
        key={key}
        className="text-[11px] font-mono panel-in"
        style={{
          color: processingLine ? "rgba(150,200,255,0.9)" : "rgba(160,195,255,0.75)",
          animationDelay: "0ms",
        }}
      >
        {text}
      </span>
    </div>
  );
}

// feedEntry key changes on each new lifecycle event so the useEffect fires reliably.
function ActivityFeed({ feedEntry }: {
  feedEntry?: { type: string; msg: string; key: number } | null;
}) {
  const [entries, setEntries] = useState<FeedEntry[]>(() => makeInitialFeed());
  const feedRef = useRef<HTMLDivElement>(null);
  const periodicIdx = useRef(0);

  // Inject any lifecycle event (command, stream start, first token, complete, etc.)
  useEffect(() => {
    if (!feedEntry) return;
    setEntries((prev) => [...prev.slice(-18), { time: ts(), type: feedEntry.type, msg: feedEntry.msg }]);
  }, [feedEntry]);

  // Background heartbeat entries — real timestamps, no execution claims
  useEffect(() => {
    const t = setInterval(() => {
      const entry = PERIODIC_ENTRIES[periodicIdx.current % PERIODIC_ENTRIES.length];
      periodicIdx.current++;
      setEntries((prev) => [...prev.slice(-18), { time: ts(), ...entry }]);
    }, 6000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
  }, [entries]);

  const typeColor = (t: string) => {
    if (t === "Atlas" || t === "Agent") return "#60a5fa";
    if (t === "System") return "#a78bfa";
    if (t === "Stream") return "#22d3ee";
    if (t === "Mission") return "#22d3ee";
    if (t === "Voice")   return "#e879f9";
    if (t === "Blueprint") return "#fbbf24";
    return "rgba(140,170,220,0.6)";
  };

  return (
    <div ref={feedRef} className="flex-1 overflow-y-auto space-y-1.5 font-mono text-[10px] min-h-0 pr-1">
      {entries.map((e, i) => (
        <div key={i} className="flex gap-2 leading-relaxed" style={{ opacity: Math.max(0.35, 1 - (entries.length - 1 - i) * 0.07) }}>
          <span style={{ color: "rgba(70,90,130,0.7)", flexShrink: 0 }}>[{e.time}]</span>
          <span style={{ color: typeColor(e.type), flexShrink: 0 }}>{e.type}:</span>
          <span style={{ color: "rgba(160,190,240,0.8)" }}>{e.msg}</span>
        </div>
      ))}
      <div className="flex items-center gap-1 mt-1">
        <span style={{ color: "rgba(100,160,255,0.6)" }}>›</span>
        <span className="cursor-blink inline-block w-1.5 h-3.5 align-middle"
          style={{ background: "rgba(100,160,255,0.7)" }} />
      </div>
    </div>
  );
}

// ── Command Interface ────────────────────────────────────────────

const INITIAL_MSG = "Atlas Mission Control online. All systems operational.\n\nType a command, ask a question, or describe your objective. I will route your request through the appropriate Atlas workers.\n\nType 'help' for available commands.";
const HISTORY_PAIRS = 7; // send last 7 exchanges (14 messages) as context

const MODEL_OPTIONS = [
  { value: "env",              label: "Default (env)" },
  { value: "anthropic/sonnet", label: "Claude Sonnet" },
  { value: "anthropic/haiku",  label: "Claude Haiku"  },
  { value: "openai/default",   label: "OpenAI"        },
  { value: "ollama/default",   label: "Ollama"        },
] as const;

const MODEL_STORAGE_KEY = "atlas.modelSelection.v1";

function CommandInterface({ onCommandSubmit, onStreamStart, onResponseReceived, onStreamEnd, onStreamChunk, submitRef, onExport, onStop, onModelChange, onInterrupt, demoMode }: {
  onCommandSubmit?:    (cmd: string) => void;
  onStreamStart?:      (provider: string) => void;
  onResponseReceived?: () => void;
  onStreamEnd?:        (fullText: string) => void;
  onStreamChunk?:      (accumulatedText: string) => void;
  submitRef?:          React.MutableRefObject<((cmd: string) => void) | null>;
  onExport?:           () => void;
  onStop?:             () => void;
  onModelChange?:      (label: string) => void;
  onInterrupt?:        () => void;
  demoMode?:           boolean;
}) {
  const [input, setInput]             = useState("");
  const [thinking, setThinking]       = useState(false);
  const [streamingText, setStreaming] = useState("");
  const [output, setOutput] = useState<{ role: "user" | "atlas"; text: string }[]>([
    { role: "atlas", text: INITIAL_MSG },
  ]);
  const outputRef          = useRef<HTMLDivElement>(null);
  const inputRef           = useRef<HTMLInputElement>(null);
  const historyRef         = useRef<string[]>([]);
  const historyIdxRef      = useRef(-1);
  const draftRef           = useRef("");
  const abortControllerRef = useRef<AbortController | null>(null);
  const [lastProvider, setLastProvider]   = useState<string>("simulated");
  const [lastModel, setLastModel]         = useState<string>("none");
  const [selectedModel, setSelectedModel] = useState<string>("env");

  // Load model selection from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(MODEL_STORAGE_KEY);
      if (stored && MODEL_OPTIONS.some((o) => o.value === stored)) setSelectedModel(stored);
    } catch { /* ignore */ }
  }, []);

  // Persist model selection on change
  useEffect(() => {
    try { localStorage.setItem(MODEL_STORAGE_KEY, selectedModel); } catch { /* ignore */ }
  }, [selectedModel]);

  // exchangeCount: how many user/atlas pairs are in output beyond the initial greeting
  const exchangeCount = Math.floor(output.filter((m) => m.role === "user").length);

  useEffect(() => {
    if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight;
  }, [output, thinking]);

  const clearSession = useCallback(() => {
    setOutput([{ role: "atlas", text: "Session cleared. Context reset. Ready for new mission." }]);
  }, []);

  const exportChat = useCallback(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const datestamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const timestamp = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const humanDate = now.toLocaleString("en-ZA", { dateStyle: "full", timeStyle: "short" });

    const lines: string[] = [
      "# Atlas Chat Export",
      "",
      `**Exported:** ${humanDate}`,
      `**Provider:** ${lastProvider}`,
      `**Exchanges:** ${exchangeCount}`,
      `**Note:** Local client-side export. No cloud sync.`,
      "",
      "---",
      "",
    ];

    for (const msg of output) {
      if (msg.role === "user") {
        lines.push(`**You**`);
        lines.push(msg.text);
      } else {
        lines.push(`**Atlas**`);
        lines.push(msg.text);
      }
      lines.push("");
    }

    const content = lines.join("\n");
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atlas-chat-${datestamp}-${timestamp}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onExport?.();
  }, [output, exchangeCount, lastProvider, onExport]);

  // Local fallback — used when /api/atlas/chat is unreachable (network error, dev server down).
  const getLocalFallback = (cmd: string): string => {
    const c = cmd.toLowerCase();
    if (c.includes("status") || c.includes("health")) return SIMULATED_RESPONSES.status;
    if (c.includes("mission") || c.includes("project")) return SIMULATED_RESPONSES.mission;
    if (c.includes("research") || c.includes("investigate")) return SIMULATED_RESPONSES.research;
    if (c.includes("build") || c.includes("code") || c.includes("develop")) return SIMULATED_RESPONSES.build;
    if (c.includes("worker") || c.includes("agent")) return SIMULATED_RESPONSES.workers;
    if (c.includes("idea") || c.includes("create") || c.includes("start")) return SIMULATED_RESPONSES.idea;
    if (c.includes("help") || c.includes("?")) return SIMULATED_RESPONSES.help;
    return SIMULATED_RESPONSES.default;
  };

  const handleSubmit = useCallback(async (overrideCmd?: string) => {
    const cmd = overrideCmd ?? input.trim();
    if (!cmd || thinking || streamingText) return;

    // Snapshot history BEFORE appending the new user message.
    const history = output
      .slice(1)
      .map((m) => ({
        role:    (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
        content: m.text,
      }))
      .slice(-(HISTORY_PAIRS * 2));

    if (!overrideCmd) {
      onInterrupt?.();  // Cancel any ongoing TTS when user types a new command
      setInput("");
      const last = historyRef.current[historyRef.current.length - 1];
      if (last !== cmd) historyRef.current = [...historyRef.current.slice(-49), cmd];
      historyIdxRef.current = -1;
      draftRef.current = "";
    }
    setOutput((prev) => [...prev, { role: "user", text: cmd }]);
    setThinking(true);
    setStreaming("");
    onCommandSubmit?.(cmd);

    let fullText = "";
    let aborted  = false;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 32_000);

    try {
      const res = await fetch("/api/atlas/chat", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ command: cmd, history, stream: true, modelSelection: selectedModel }),
        signal:  controller.signal,
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const provider = res.headers.get("X-Atlas-Provider") ?? "simulated";
      const model    = res.headers.get("X-Atlas-Model")    ?? "none";
      setLastProvider(provider);
      setLastModel(model);
      onStreamStart?.(provider);

      const reader  = res.body.getReader();
      const decoder = new TextDecoder();
      let firstChunk = true;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullText += chunk;

        if (firstChunk) {
          firstChunk = false;
          setThinking(false);
          onResponseReceived?.();
        }

        setStreaming(fullText);
        onStreamChunk?.(fullText);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        // Manual stop or 32 s timeout — preserve whatever arrived
        aborted = true;
        setThinking(false);
      } else {
        // Real network error — local fallback
        setLastProvider("simulated");
        setLastModel("none");
        fullText = getLocalFallback(cmd);
        setThinking(false);
        onResponseReceived?.();
      }
    } finally {
      clearTimeout(timeoutId);
      abortControllerRef.current = null;
    }

    setStreaming("");
    const finalText = aborted
      ? (fullText ? fullText + "\n\n[stopped]" : "Response stopped.")
      : (fullText || "No response from Atlas.");
    setOutput((prev) => [...prev, { role: "atlas", text: finalText }]);
    if (aborted) {
      onStop?.();
    } else {
      onStreamEnd?.(finalText);
    }
  }, [input, thinking, streamingText, output, onCommandSubmit, onStreamStart, onResponseReceived, onStreamEnd, onStreamChunk]);

  // Expose handleSubmit via ref so AtlasCommandView can submit voice commands imperatively
  useEffect(() => {
    if (submitRef) submitRef.current = handleSubmit;
  }, [handleSubmit, submitRef]);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Esc — blur input if it is currently focused
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
        return;
      }

      const meta = e.metaKey || e.ctrlKey;
      if (!meta) return;

      if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Enter") {
        // handleSubmit already guards empty/thinking/streaming internally
        e.preventDefault();
        handleSubmit();
      } else if ((e.key === "e" || e.key === "E") && exchangeCount > 0) {
        e.preventDefault();
        exportChat();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSubmit, exportChat, exchangeCount]);

  return (
    <div className="flex flex-col h-full" style={{ minHeight: 0 }}>
      {/* Header — two compact rows */}
      <div className="mb-2">
        {/* Row 1: title + AI/SIM badge + waveform */}
        <div className="flex items-center gap-2 mb-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-green-400 led-pulse" style={{ color: "#4ade80" }} />
          <span className="text-xs font-mono font-bold tracking-wider" style={{ color: "rgba(140,185,255,0.8)" }}>
            ATLAS COMMAND INTERFACE
          </span>
          {demoMode ? (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: "rgba(20,180,210,0.15)", color: "#22d3ee", border: "1px solid rgba(20,200,240,0.28)" }}>
              DEMO
            </span>
          ) : lastProvider !== "simulated" && lastProvider !== "error" ? (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: "rgba(40,180,80,0.15)", color: "#4ade80", border: "1px solid rgba(40,200,80,0.25)" }}>
              AI
            </span>
          ) : (
            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: "rgba(180,140,20,0.12)", color: "#fbbf24", border: "1px solid rgba(200,160,20,0.18)" }}>
              SIM
            </span>
          )}
          <div className="flex items-end gap-0.5 ml-auto h-5">
            <WaveformBar className="wave-1" height="4px" />
            <WaveformBar className="wave-2" height="8px" />
            <WaveformBar className="wave-3" height="6px" />
            <WaveformBar className="wave-4" height="3px" />
            <WaveformBar className="wave-5" height="10px" />
            <WaveformBar className="wave-6" height="5px" />
            <WaveformBar className="wave-7" height="7px" />
          </div>
        </div>
        {/* Row 2: model selector + session controls */}
        <div className="flex items-center gap-1.5">
          <select
            value={selectedModel}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedModel(val);
              const label = MODEL_OPTIONS.find((o) => o.value === val)?.label ?? val;
              onModelChange?.(label);
            }}
            disabled={thinking || !!streamingText}
            className="text-[9px] font-mono rounded outline-none cursor-pointer disabled:opacity-30"
            style={{
              background: "rgba(10,14,38,0.8)",
              border:     "1px solid rgba(60,90,160,0.3)",
              color:      "rgba(120,165,240,0.75)",
              padding:    "1px 4px",
            }}
          >
            {MODEL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}
                style={{ background: "rgba(10,14,38,1)", color: "rgba(180,210,255,0.9)" }}>
                {o.label}
              </option>
            ))}
          </select>
          {exchangeCount > 0 && (
            <>
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                style={{ background: "rgba(100,160,255,0.08)", color: "rgba(140,185,255,0.55)", border: "1px solid rgba(80,120,200,0.18)" }}>
                MEM {exchangeCount}
              </span>
              <button
                onClick={clearSession}
                className="text-[9px] font-mono px-1 py-0.5 rounded transition-opacity hover:opacity-100 opacity-40"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
                title="Clear session memory"
              >
                CLR
              </button>
              <button
                onClick={exportChat}
                className="flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded transition-opacity hover:opacity-100 opacity-40"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
                title="Export chat as Markdown"
              >
                <Download className="w-2.5 h-2.5" />
                EXPORT
              </button>
            </>
          )}
        </div>
      </div>

      {/* Provider / model status strip */}
      {(() => {
        const expectedProvider: Record<string, string> = {
          "anthropic/sonnet": "anthropic",
          "anthropic/haiku":  "anthropic",
          "openai/default":   "openai",
          "ollama/default":   "ollama",
        };
        const expected = expectedProvider[selectedModel];
        const isFallback = !!expected && exchangeCount > 0 && lastProvider !== expected;
        const isAI = lastProvider !== "simulated";
        const modeColor  = isAI ? "#4ade80" : "#fbbf24";
        const modeLabel  = isAI ? "AI" : "SIM";
        const modelLabel = lastModel === "none" ? "local fallback" : lastModel;

        return (
          <div className="flex items-center gap-1.5 mb-1 px-0.5 flex-wrap"
            style={{ fontSize: "9px", fontFamily: "'JetBrains Mono', monospace" }}>
            {demoMode ? (
              <>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Mode:</span>
                <span style={{ color: "#22d3ee" }}>DEMO</span>
                <span style={{ color: "rgba(80,110,160,0.25)" }}>·</span>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Provider:</span>
                <span style={{ color: "rgba(140,180,255,0.6)" }}>Atlas AI Core</span>
                <span style={{ color: "rgba(80,110,160,0.25)" }}>·</span>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Model:</span>
                <span style={{ color: "rgba(80,110,160,0.3)", letterSpacing: "0.05em" }}>█████████████</span>
              </>
            ) : exchangeCount === 0 ? (
              <span style={{ color: "rgba(80,110,160,0.4)" }}>
                — awaiting first response —
              </span>
            ) : (
              <>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Mode:</span>
                <span style={{ color: modeColor }}>{modeLabel}</span>
                <span style={{ color: "rgba(80,110,160,0.25)" }}>·</span>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Provider:</span>
                <span style={{ color: "rgba(140,180,255,0.6)" }}>{lastProvider}</span>
                <span style={{ color: "rgba(80,110,160,0.25)" }}>·</span>
                <span style={{ color: "rgba(80,110,160,0.35)" }}>Model:</span>
                <span style={{ color: "rgba(140,180,255,0.6)" }}>{modelLabel}</span>
                {isFallback && (
                  <>
                    <span style={{ color: "rgba(80,110,160,0.25)" }}>·</span>
                    <span style={{ color: "#fbbf24", opacity: 0.7 }}>fallback active</span>
                  </>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Response area */}
      <div
        ref={outputRef}
        className="flex-1 overflow-y-auto space-y-4 pr-2 min-h-0 mb-3"
        style={{ fontSize: "12px", fontFamily: "'JetBrains Mono', monospace" }}
      >
        {output.map((msg, i) => (
          <div key={i}>
            {msg.role === "user" ? (
              <div className="flex gap-2">
                <span style={{ color: "rgba(100,160,255,0.7)" }}>You›</span>
                <span style={{ color: "rgba(200,220,255,0.9)" }}>{msg.text}</span>
              </div>
            ) : (
              <div className="flex gap-2">
                <span className="shrink-0" style={{ color: "#4ade80" }}>AT›</span>
                <span style={{ color: "rgba(180,210,255,0.85)", whiteSpace: "pre-line", lineHeight: 1.7 }}>
                  {msg.text}
                </span>
              </div>
            )}
          </div>
        ))}

        {/* Thinking dots — visible only before first chunk arrives */}
        {thinking && !streamingText && (
          <div className="flex gap-2 items-center">
            <span style={{ color: "#4ade80" }}>AT›</span>
            <span style={{ color: "rgba(140,185,255,0.6)" }}>Processing</span>
            {[0, 1, 2].map((d) => (
              <span
                key={d}
                className="inline-block w-1.5 h-1.5 rounded-full"
                style={{
                  background: "rgba(100,160,255,0.8)",
                  animation: `thinking-dot 1.2s ease-in-out infinite`,
                  animationDelay: `${d * 0.2}s`,
                }}
              />
            ))}
          </div>
        )}

        {/* Streaming text — replaces thinking dots, shows progressive output with cursor */}
        {streamingText && (
          <div className="flex gap-2">
            <span className="shrink-0" style={{ color: "#4ade80" }}>AT›</span>
            <span style={{ color: "rgba(180,210,255,0.85)", whiteSpace: "pre-line", lineHeight: 1.7 }}>
              {streamingText}
              <span
                className="cursor-blink inline-block w-[7px] h-[13px] align-text-bottom ml-[2px] rounded-[1px]"
                style={{ background: "rgba(100,160,255,0.75)" }}
              />
            </span>
          </div>
        )}
      </div>

      {/* Input */}
      <div
        className="flex items-center gap-2 px-3 py-2.5 rounded"
        style={{
          background: "rgba(12,18,40,0.9)",
          border: "1px solid rgba(80,120,200,0.35)",
          boxShadow: "0 0 20px rgba(60,100,200,0.08)",
        }}
      >
        <ChevronRight className="w-3 h-3 shrink-0" style={{ color: "rgba(100,160,255,0.6)" }} />
        <input
          ref={inputRef}
          className="flex-1 bg-transparent outline-none text-xs font-mono placeholder:opacity-40"
          style={{ color: "rgba(200,225,255,0.95)", fontFamily: "'JetBrains Mono', monospace" }}
          placeholder="Enter command or describe your objective..."
          value={input}
          onChange={(e) => {
            if (historyIdxRef.current !== -1) {
              historyIdxRef.current = -1;
              draftRef.current = "";
            }
            setInput(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { handleSubmit(); return; }
            const hist = historyRef.current;
            if (!hist.length || e.metaKey || e.ctrlKey || e.altKey) return;
            if (e.key === "ArrowUp") {
              e.preventDefault();
              if (historyIdxRef.current === -1) {
                draftRef.current = input;
                historyIdxRef.current = hist.length - 1;
              } else if (historyIdxRef.current > 0) {
                historyIdxRef.current -= 1;
              }
              setInput(hist[historyIdxRef.current]);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              if (historyIdxRef.current === -1) return;
              if (historyIdxRef.current < hist.length - 1) {
                historyIdxRef.current += 1;
                setInput(hist[historyIdxRef.current]);
              } else {
                historyIdxRef.current = -1;
                setInput(draftRef.current);
              }
            }
          }}
          autoFocus
        />
        {(thinking || !!streamingText) ? (
          <button
            onClick={stopStreaming}
            className="p-1 rounded transition-all"
            style={{ color: "#f87171" }}
            title="Stop response"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        ) : (
          <button
            onClick={() => handleSubmit()}
            disabled={!input.trim()}
            className="p-1 rounded transition-all disabled:opacity-30"
            style={{ color: "rgba(100,160,255,0.8)" }}
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Shortcut hints */}
      <div className="flex items-center gap-3 pt-1 px-1">
        <span className="text-[8px] font-mono" style={{ color: "rgba(80,110,160,0.4)" }}>⌘K focus</span>
        <span className="text-[8px] font-mono" style={{ color: "rgba(80,110,160,0.4)" }}>⌘↵ send</span>
        <span className="text-[8px] font-mono" style={{ color: "rgba(80,110,160,0.4)" }}>⌘E export</span>
        <span className="text-[8px] font-mono" style={{ color: "rgba(80,110,160,0.4)" }}>ESC blur</span>
        <span className="text-[8px] font-mono" style={{ color: "rgba(80,110,160,0.4)" }}>↑↓ history</span>
      </div>
    </div>
  );
}

// ── Main View ────────────────────────────────────────────────────

export function AtlasCommandView() {
  const [tick, setTick]                         = useState(0);
  const sessionStart                             = useRef(Date.now());

  // Command burst + lifecycle state
  const [burstSignal, setBurstSignal]           = useState(0);
  const [processing, setProcessing]             = useState(false);
  const [isStreaming, setIsStreaming]            = useState(false);
  const [faceState, setFaceState]               = useState<FaceState>("idle");
  const [sessionExchanges, setSessionExchanges] = useState(0);
  const [sessionProvider, setSessionProvider]   = useState("simulated");
  const [feedEntry, setFeedEntry]               = useState<{ type: string; msg: string; key: number } | null>(null);
  const [missions, setMissions]                 = useState<Mission[]>(() => makeInitialMissions());
  const pendingMissionIdRef                     = useRef<number | null>(null);
  const missionFirstSaveRef                     = useRef(true); // skip save on mount, before localStorage load
  const [readiness, setReadiness]               = useState<{ label: string; pct: number }[]>(DEFAULT_READINESS);
  const readinessFirstSaveRef                   = useRef(true);
  const speakTimerRef                            = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [demoMode, setDemoMode]                 = useState(false);
  const [showVoiceDebug, setShowVoiceDebug]     = useState(false);
  const [archiveRefreshKey,   setArchiveRefreshKey]   = useState(0);
  const [diagArchiveSummary,  setDiagArchiveSummary]  = useState(() => getMissionConceptArchiveSummary());
  const [diagPendingClear,    setDiagPendingClear]    = useState(false);
  const [archiveReviewRecord, setArchiveReviewRecord] = useState<MissionConceptArchiveRecord | null>(null);
  const [showReadiness, setShowReadiness]       = useState(false);
  const [testMouthActive, setTestMouthActive]   = useState(false);
  const testMouthTimerRef                       = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [candidatePreview, setCandidatePreview] = useState(false);
  // Voice latency diagnostics — command-level timings
  const [lastCommandAt,   setLastCommandAt]     = useState<number | null>(null);
  const [lastAckQueuedMs, setLastAckQueuedMs]   = useState<number | null>(null);
  const [selectedWorker, setSelectedWorker]     = useState<Worker | null>(null);
  // Worker assignments — keyed by mission id, pre-seeded for initial + demo missions
  const [assignments, setAssignments] = useState<Record<number, WorkerAssignment[]>>(() => {
    const result: Record<number, WorkerAssignment[]> = {};
    for (const m of makeInitialMissions()) { result[m.id] = generateAssignments(m); }
    for (const m of DEMO_MISSIONS)         { result[m.id] = generateAssignments(m); }
    return result;
  });
  // Streaming TTS state — cleaned text buffer + position in raw accumulated text
  const speechBufferRef                         = useRef("");
  const lastProcessedIndexRef                   = useRef(0);

  const fireFeedEntry = useCallback((type: string, msg: string) => {
    setFeedEntry({ type, msg, key: Date.now() });
  }, []);

  // Listen for nav events dispatched from the page shell
  useEffect(() => {
    const handler = (e: Event) => {
      const label = (e as CustomEvent<{ label: string }>).detail?.label;
      if (label) fireFeedEntry("Nav", `Navigated: ${label}`);
    };
    window.addEventListener("atlas:nav", handler);
    return () => window.removeEventListener("atlas:nav", handler);
  }, [fireFeedEntry]);

  useEffect(() => {
    setDiagArchiveSummary(getMissionConceptArchiveSummary());
  }, [archiveRefreshKey]);

  // ── Voice ────────────────────────────────────────────────────────
  const commandSubmitRef = useRef<((cmd: string) => void) | null>(null);
  const voiceRef         = useRef<ReturnType<typeof useAtlasVoice> | null>(null);

  const handleVoiceCommand = useCallback((text: string) => {
    const commandAt = Date.now();
    setLastCommandAt(commandAt);
    // Interrupt any ongoing TTS + clear speech buffer before acking new command
    voiceRef.current?.cancelSpeech();
    speechBufferRef.current       = "";
    lastProcessedIndexRef.current = 0;
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    voiceRef.current?.enqueueSpeech("Got it.");
    setLastAckQueuedMs(Date.now() - commandAt);
    commandSubmitRef.current?.(text);
    const short = text.length > 35 ? text.slice(0, 35) + "…" : text;
    fireFeedEntry("Voice", `Voice command: "${short}"`);
  }, [fireFeedEntry]);

  const handleVoiceWake = useCallback((_greeting: string) => {
    fireFeedEntry("Voice", "Wake phrase detected — greeting");
  }, [fireFeedEntry]);

  const handleVoiceStateChange = useCallback((s: VoiceState) => {
    if (s === "wake_listening") {
      // Teal "listening" state — Atlas is ears-up waiting for wake phrase
      setFaceState((prev) => (prev === "thinking" || prev === "speaking") ? prev : "listening");
    }
    if (s === "command_listening") setFaceState("listening");  // actively listening for command
    if (s === "awake_greeting")    setFaceState("speaking");
    if (s === "thinking")          setFaceState("thinking");
    if (s === "idle_timeout") {
      setFaceState((prev) => (prev === "thinking" || prev === "speaking") ? prev : "idle");
    }
    if (s === "voice_off") {
      setFaceState((prev) => (prev === "thinking" || prev === "speaking") ? prev : "idle");
    }
    if (s === "wake_listening")    fireFeedEntry("Voice", "Listening for 'Hi Atlas'…");
    if (s === "command_listening") fireFeedEntry("Voice", "Voice command mode — listening");
    if (s === "idle_timeout")      fireFeedEntry("Voice", "Voice idle — silence timeout");
    if (s === "permission_denied") fireFeedEntry("Voice", "Microphone access denied");
    if (s === "unsupported")       fireFeedEntry("Voice", "Voice not supported by browser");
    if (s === "voice_off")         fireFeedEntry("Voice", "Voice mode disabled");
  }, [fireFeedEntry, setFaceState]);

  const voice = useAtlasVoice({
    onCommand:          handleVoiceCommand,
    onWake:             handleVoiceWake,
    onVoiceStateChange: handleVoiceStateChange,
  });
  // Keep voiceRef current so handleStreamEnd can access without stale closure
  voiceRef.current = voice;

  const handleCommandSubmit = useCallback((cmd: string) => {
    // Reset streaming TTS state for new response
    speechBufferRef.current       = "";
    lastProcessedIndexRef.current = 0;
    setBurstSignal((n) => n + 1);
    setProcessing(true);
    setFaceState("thinking");
    setTimeout(() => setProcessing(false), 2200);
    const preview = cmd.length > 38 ? cmd.slice(0, 38) + "…" : cmd;
    fireFeedEntry("System", `Command: "${preview}"`);

    if (detectMissionIntent(cmd)) {
      const newMission: Mission = {
        id:            Date.now(),
        title:         extractMissionTitle(cmd),
        sourceCommand: cmd,
        status:        "PLANNING",
        stage:         determineStage(cmd),
        priority:      determinePriority(cmd),
        createdAt:     ts(),
      };
      pendingMissionIdRef.current = newMission.id;
      setMissions((prev) => [newMission, ...prev].slice(0, 8));
      const short = newMission.title.length > 30 ? newMission.title.slice(0, 30) + "…" : newMission.title;
      fireFeedEntry("Mission", `Mission drafted: "${short}"`);

      // Generate suggested worker assignments for this mission
      const newAssignments = generateAssignments(newMission);
      setAssignments((prev) => ({ ...prev, [newMission.id]: newAssignments }));
      const workerNames = newAssignments
        .filter(a => a.workerId !== "atlas")
        .map(a => WORKER_REGISTRY.find(w => w.id === a.workerId)?.name ?? a.workerId)
        .slice(0, 3)
        .join(", ");
      if (workerNames) fireFeedEntry("Agent", `Atlas assigned: ${workerNames}`);
      fireFeedEntry("System", "Execution approval required before worker activation");
    }
  }, [fireFeedEntry]);

  const handleStreamStart = useCallback((provider: string) => {
    setSessionProvider(provider);
    setIsStreaming(true);
    fireFeedEntry("Stream", `AI stream open — ${provider}`);
  }, [fireFeedEntry]);

  // Fires for every streamed chunk — feeds sentence-by-sentence TTS when voice is active.
  const handleStreamChunk = useCallback((accumulatedText: string) => {
    const v  = voiceRef.current;
    const vs = v?.voiceStateRef.current;
    if (!v || vs === "voice_off" || vs === "unsupported" || vs === "permission_denied") return;

    // Extract only the new raw text since last processed position
    const newRaw = accumulatedText.slice(lastProcessedIndexRef.current);
    if (!newRaw) return;
    lastProcessedIndexRef.current = accumulatedText.length;

    // Clean and append to speech buffer
    speechBufferRef.current += cleanTextForSpeech(newRaw);

    // Detect complete sentences and enqueue them
    const [sentences, remainder] = extractSentences(speechBufferRef.current);
    speechBufferRef.current = remainder;

    for (const sentence of sentences) {
      v.enqueueSpeech(sentence);
    }
  }, []);

  // Fires on first chunk — face starts speaking, no idle timer yet.
  const handleResponseReceived = useCallback(() => {
    setFaceState("speaking");
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    fireFeedEntry("Atlas", "First token received — response streaming");
  }, [fireFeedEntry]);

  // Fires when stream fully completes — increment exchanges, start 1.5s idle transition.
  const handleStreamEnd = useCallback((fullText: string) => {
    setIsStreaming(false);
    setSessionExchanges((n) => n + 1);
    fireFeedEntry("System", "Response complete — memory updated");

    const mId = pendingMissionIdRef.current;
    if (mId !== null) {
      pendingMissionIdRef.current = null;
      setMissions((prev) =>
        prev.map((m) => m.id === mId ? { ...m, status: "READY_FOR_REVIEW" as MissionStatus } : m)
      );
      fireFeedEntry("Mission", "Mission ready for review");
    }

    const v  = voiceRef.current;
    const vs = v?.voiceStateRef.current;
    if (v && vs && vs !== "voice_off" && vs !== "unsupported" && vs !== "permission_denied") {
      // Enqueue any remaining text in the speech buffer (sentences not yet spoken)
      const remainder = speechBufferRef.current.trim();
      speechBufferRef.current       = "";
      lastProcessedIndexRef.current = 0;
      if (remainder) v.enqueueSpeech(remainder);

      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      setFaceState("speaking");
      fireFeedEntry("Voice", "Atlas speaking response…");

      // When all queued sentences finish, resume command listening
      v.setOnQueueDrained(() => {
        v.resumeCommandListening();
        speakTimerRef.current = setTimeout(() => setFaceState("idle"), 1500);
      });
    } else {
      speechBufferRef.current       = "";
      lastProcessedIndexRef.current = 0;
      if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
      speakTimerRef.current = setTimeout(() => setFaceState("idle"), 1500);
    }
  }, [fireFeedEntry]);

  const handleStop = useCallback(() => {
    setIsStreaming(false);
    if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
    if (testMouthTimerRef.current) { clearTimeout(testMouthTimerRef.current); setTestMouthActive(false); }
    voiceRef.current?.cancelSpeech();  // clears queue + cancels synthesis
    speechBufferRef.current       = "";
    lastProcessedIndexRef.current = 0;
    setFaceState("idle");
    fireFeedEntry("System", "Response stopped by user");
    fireFeedEntry("Voice", "Voice speech stopped");
  }, [fireFeedEntry]);

  // Persist missions — skip on first mount so the load effect below can read before we overwrite
  useEffect(() => {
    if (missionFirstSaveRef.current) {
      missionFirstSaveRef.current = false;
      return;
    }
    try {
      localStorage.setItem(MISSION_STORAGE_KEY, JSON.stringify(missions));
    } catch { /* quota exceeded or storage unavailable — ignore */ }
  }, [missions]);

  // Rehydrate missions from localStorage on client mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(MISSION_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(isValidMission).slice(0, 8);
          if (valid.length > 0) {
            setMissions(valid);
            // Seed assignments for any loaded missions not already in state
            setAssignments(prev => {
              const next = { ...prev };
              for (const m of valid) { if (!next[m.id]) next[m.id] = generateAssignments(m); }
              return next;
            });
            fireFeedEntry("System", `Loaded ${valid.length} local mission draft${valid.length !== 1 ? "s" : ""}`);
          }
        }
      }
    } catch { /* localStorage unavailable or corrupt — use default state */ }
  }, [fireFeedEntry]);

  const clearMissions = useCallback(() => {
    setMissions([]);
    try { localStorage.removeItem(MISSION_STORAGE_KEY); } catch { /* ignore */ }
    fireFeedEntry("System", "Mission queue cleared");
  }, [fireFeedEntry]);

  // ── Assignment approval handlers ─────────────────────────────────

  const handleApproveAssignment = useCallback((a: WorkerAssignment) => {
    setAssignments(prev => {
      const updated = { ...prev };
      if (updated[a.missionId]) {
        updated[a.missionId] = updated[a.missionId].map(x =>
          x.id === a.id ? { ...x, status: "READY_FOR_EXECUTION" as AssignmentStatus } : x
        );
      }
      return updated;
    });
    const workerName = WORKER_REGISTRY.find(w => w.id === a.workerId)?.name ?? a.workerId;
    fireFeedEntry("Agent", `Dean approved ${workerName} assignment`);
    fireFeedEntry("System", "Assignment ready for future execution");
  }, [fireFeedEntry]);

  const handleRejectAssignment = useCallback((a: WorkerAssignment) => {
    setAssignments(prev => {
      const updated = { ...prev };
      if (updated[a.missionId]) {
        updated[a.missionId] = updated[a.missionId].map(x =>
          x.id === a.id ? { ...x, status: "REJECTED" as AssignmentStatus } : x
        );
      }
      return updated;
    });
    const workerName = WORKER_REGISTRY.find(w => w.id === a.workerId)?.name ?? a.workerId;
    fireFeedEntry("System", `Assignment rejected: ${workerName}`);
  }, [fireFeedEntry]);

  const handleApproveAll = useCallback((missionId: number) => {
    setAssignments(prev => ({
      ...prev,
      [missionId]: (prev[missionId] ?? []).map(a =>
        a.status === "WAITING_APPROVAL"
          ? { ...a, status: "READY_FOR_EXECUTION" as AssignmentStatus }
          : a
      ),
    }));
    fireFeedEntry("Agent", "All pending assignments approved");
    fireFeedEntry("System", "Assignments ready for future execution");
  }, [fireFeedEntry]);

  // ── Pipeline integration ──────────────────────────────────────────
  const [pipelineIds, setPipelineIds] = useState<Set<number>>(() => new Set());

  const handleSendToPipeline = useCallback(async (mission: Mission) => {
    const missionAsgn  = assignments[mission.id] ?? [];
    const readyAsgn    = missionAsgn.filter(a => a.status === "READY_FOR_EXECUTION");
    const assignSummary = readyAsgn.map(a => {
      const w = WORKER_REGISTRY.find(x => x.id === a.workerId);
      return `- ${w?.name ?? a.workerId}: ${a.title}`;
    }).join("\n");

    const description = [
      `Source: "${mission.sourceCommand}"`,
      `Origin: Atlas Mission Control`,
      `Stage: ${mission.stage}`,
      `Priority: ${mission.priority}`,
      ``,
      `APPROVED ASSIGNMENTS (${readyAsgn.length}):`,
      assignSummary || "None",
      ``,
      `SAFETY: Draft only — approvalRequired: true — executionAllowed: false`,
      `No workers have been dispatched. This is a pipeline intake record only.`,
    ].join("\n");

    try {
      const res = await fetch("/api/missions", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name: mission.title, description }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { error?: string };
        fireFeedEntry("System", `Pipeline POST failed: ${err.error ?? res.status}`);
        return;
      }
      setPipelineIds(prev => new Set([...prev, mission.id]));
      const short = mission.title.length > 28 ? mission.title.slice(0, 28) + "…" : mission.title;
      fireFeedEntry("Agent", `Mission "${short}" sent to local pipeline draft`);
      fireFeedEntry("System", "Draft mission created — no execution triggered");
    } catch {
      fireFeedEntry("System", "Pipeline POST error — local DB unreachable");
    }
  }, [assignments, fireFeedEntry]);

  // ── Pipeline Dashboard fetch ──────────────────────────────────────
  const [pipelineMissions, setPipelineMissions]           = useState<DbMission[] | null>(null);
  const [pipelineLoading, setPipelineLoading]             = useState(false);
  const [pipelineError, setPipelineError]                 = useState<string | null>(null);
  const [latestReviewState, setLatestReviewState]         = useState<DryRunReviewState>("NOT_REVIEWED");
  const [latestPreviewWorkerId, setLatestPreviewWorkerId] = useState<string | null>(null);
  const [reviewHistoryRefresh, setReviewHistoryRefresh]   = useState(0);
  const [reviewHistory, setReviewHistory]                 = useState<DryRunReviewRow[]>([]);
  const [activeDryRunBlueprint, setActiveDryRunBlueprint] = useState<BusinessConceptBlueprint | null>(null);

  const fetchPipeline = useCallback(async () => {
    setPipelineLoading(true);
    setPipelineError(null);
    try {
      const res  = await fetch("/api/missions");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { missions: DbMission[] };
      setPipelineMissions(data.missions);
    } catch (e) {
      setPipelineError(e instanceof Error ? e.message : "Unknown error");
      setPipelineMissions([]);
    } finally {
      setPipelineLoading(false);
    }
  }, []);

  const handleRefreshPipeline = useCallback(() => {
    fetchPipeline();
    fireFeedEntry("System", "Pipeline refreshed from local DB");
  }, [fetchPipeline, fireFeedEntry]);

  const handleGateInspect = useCallback(() => {
    fireFeedEntry("System", "Execution gate inspected — locked by safety policy");
  }, [fireFeedEntry]);

  const handleWorkerInspect = useCallback(() => {
    fireFeedEntry("System", "Worker charter inspected — execution remains locked");
  }, [fireFeedEntry]);

  // Initial load on mount
  useEffect(() => {
    fetchPipeline();
  }, [fetchPipeline]);

  // Auto-refresh after a new mission is sent to pipeline
  useEffect(() => {
    if (pipelineIds.size > 0) fetchPipeline();
  }, [pipelineIds, fetchPipeline]);

  // Fetch review history on mount and when a new review is saved
  useEffect(() => {
    if (demoMode) return;
    fetch("/api/atlas/dry-run-reviews?limit=100")
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then((data: { reviews: DryRunReviewRow[] }) => setReviewHistory(data.reviews))
      .catch(() => {}); // silently ignore — ReviewHistoryPanel shows its own error
  }, [demoMode, reviewHistoryRefresh]);

  // Persist readiness — skip on mount until load effect has run
  useEffect(() => {
    if (readinessFirstSaveRef.current) {
      readinessFirstSaveRef.current = false;
      return;
    }
    try {
      localStorage.setItem(READINESS_STORAGE_KEY, JSON.stringify(readiness));
    } catch { /* quota exceeded or unavailable */ }
  }, [readiness]);

  // Rehydrate readiness from localStorage — merge with defaults so new categories always appear
  useEffect(() => {
    try {
      const raw = localStorage.getItem(READINESS_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(isValidReadinessItem);
          const merged = DEFAULT_READINESS.map((def) => {
            const stored = valid.find((r) => r.label === def.label);
            return stored ?? def;
          });
          setReadiness(merged);
        }
      }
    } catch { /* localStorage unavailable or corrupt — use defaults */ }
  }, []);

  const updateReadiness = useCallback((label: string, pct: number) => {
    setReadiness((prev) => prev.map((r) => r.label === label ? { ...r, pct } : r));
  }, []);

  const resetReadiness = useCallback(() => {
    setReadiness(DEFAULT_READINESS);
    try { localStorage.removeItem(READINESS_STORAGE_KEY); } catch { /* ignore */ }
  }, []);

  // ── Notes ────────────────────────────────────────────────────────
  const [notes, setNotes]                     = useState("");
  const [notesSaveStatus, setNotesSaveStatus] = useState<"saved" | "editing">("saved");
  const notesDebounceRef                      = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load notes from localStorage on mount (client only)
  useEffect(() => {
    try {
      const stored = localStorage.getItem(NOTES_STORAGE_KEY);
      if (stored !== null) setNotes(stored);
    } catch { /* localStorage unavailable */ }
  }, []);

  const handleNotesChange = useCallback((text: string) => {
    setNotes(text);
    setNotesSaveStatus("editing");
    if (notesDebounceRef.current) clearTimeout(notesDebounceRef.current);
    notesDebounceRef.current = setTimeout(() => {
      try { localStorage.setItem(NOTES_STORAGE_KEY, text); } catch { /* quota exceeded */ }
      setNotesSaveStatus("saved");
    }, 500);
  }, []);

  const clearNotes = useCallback(() => {
    setNotes("");
    setNotesSaveStatus("saved");
    if (notesDebounceRef.current) clearTimeout(notesDebounceRef.current);
    try { localStorage.removeItem(NOTES_STORAGE_KEY); } catch { /* ignore */ }
  }, []);

  const sendNoteToAtlas = useCallback(() => {
    const trimmed = notes.trim();
    if (!trimmed) return;
    const cmd = `Review these notes and help me turn them into clear next actions:\n\n${trimmed}`;
    commandSubmitRef.current?.(cmd);
    fireFeedEntry("System", "Notes sent manually to Atlas");
  }, [notes, fireFeedEntry]);

  // Tick every 2s for uptime
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, []);

  // Real session uptime since page load — tick triggers recalculation every 2s
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  tick; // read tick so React re-evaluates this on each tick
  const elapsedSecs = Math.floor((Date.now() - sessionStart.current) / 1000);
  const uptimeMins  = Math.floor(elapsedSecs / 60);
  const uptimeSecs2 = elapsedSecs % 60;
  const uptime      = `${String(uptimeMins).padStart(2, "0")}:${String(uptimeSecs2).padStart(2, "0")}`;

  const providerLabel = sessionProvider === "anthropic" ? "ANTHROPIC"
    : sessionProvider === "openai" ? "OPENAI"
    : sessionProvider === "ollama" ? "OLLAMA"
    : "SIMULATED";
  const providerColor = sessionProvider === "simulated" ? "#fbbf24" : "#4ade80";
  const providerSub   = sessionProvider === "simulated" ? "no key" : "real AI";

  // Compute worker assignment states and approval metrics for the render
  const activeMissions     = demoMode ? DEMO_MISSIONS : missions;
  const allActiveAsgn      = activeMissions.flatMap(m => assignments[m.id] ?? []);
  const pendingApprovalCount = allActiveAsgn.filter(a => a.status === "WAITING_APPROVAL").length;
  const readyAsgnCount     = allActiveAsgn.filter(a => a.status === "READY_FOR_EXECUTION").length;
  const rejectedAsgnCount  = allActiveAsgn.filter(a => a.status === "REJECTED").length;

  const assignedWorkerIds = new Set<string>(
    allActiveAsgn.filter(a => a.status !== "REJECTED").map(a => a.workerId)
  );
  const readyWorkerIds = new Set<string>(
    allActiveAsgn.filter(a => a.status === "READY_FOR_EXECUTION").map(a => a.workerId)
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative"
      style={{ background: "oklch(0.11 0.018 250)" }}>

      {/* Worker detail panel overlay */}
      {selectedWorker && (
        <WorkerDetailPanel
          worker={selectedWorker}
          onClose={() => setSelectedWorker(null)}
          onInspect={handleWorkerInspect}
          allAssignments={assignments}
          missions={missions}
          pipelineMissions={pipelineMissions}
          reviewState={latestReviewState}
          isLastPreviewedWorker={latestPreviewWorkerId === selectedWorker.id}
          savedReviewCount={reviewHistory.filter(r => r.worker_id === selectedWorker.id).length}
        />
      )}

      {/* Layer 1: fine tactical grid (z=0) */}
      <div className="absolute inset-0 tactical-grid pointer-events-none"
        style={{ zIndex: 0, opacity: 0.55 }} />

      {/* Layer 2: constellation canvas (z=1) — receives burst signal on command submit */}
      <ConstellationBackground burstSignal={burstSignal} />

      {/* Layer 3: ambient radial glow blobs (z=2) */}
      <div className="absolute pointer-events-none" style={{
        zIndex: 2,
        width: 600, height: 600,
        top: "0%", left: "38%", transform: "translateX(-50%)",
        background: "radial-gradient(circle, rgba(60,100,220,0.07) 0%, transparent 65%)",
        borderRadius: "50%",
      }} />
      <div className="absolute pointer-events-none" style={{
        zIndex: 2,
        width: 450, height: 450,
        bottom: "5%", right: "18%",
        background: "radial-gradient(circle, rgba(80,45,190,0.06) 0%, transparent 65%)",
        borderRadius: "50%",
      }} />
      <div className="absolute pointer-events-none" style={{
        zIndex: 2,
        width: 340, height: 340,
        top: "15%", left: "50%", transform: "translateX(-50%)",
        background: "radial-gradient(circle, rgba(40,90,200,0.06) 0%, transparent 70%)",
        borderRadius: "50%",
      }} />

      {/* ── MAIN GRID ── */}
      <div className="relative z-10 flex h-full overflow-hidden gap-0">

        {/* ═══ LEFT COLUMN ═══ */}
        <div className="w-[252px] shrink-0 flex flex-col gap-2.5 p-3 overflow-y-auto"
          style={{ borderRight: "1px solid rgba(50,65,110,0.4)" }}>

          {/* System header */}
          <div className="flex items-center gap-2 px-1 pt-1">
            <Cpu className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
              style={{ color: "rgba(120,155,210,0.7)" }}>System Status</span>
          </div>

          <SystemMetric icon={Activity}  label="Session" value={`${sessionExchanges} exch.`} sub="in memory" color="#4ade80" />
          <SystemMetric icon={Database} label="Provider" value={demoMode ? "ATLAS AI" : providerLabel} sub={demoMode ? "demo mode" : providerSub} color={demoMode ? "#22d3ee" : providerColor} />
          <SystemMetric icon={Network}  label="Uptime"   value={uptime} sub="session" color="#a78bfa" />

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          {/* Worker Registry Overview — department structure at a glance */}
          <WorkerRegistryOverviewPanel />

          {/* Workers header */}
          <div className="flex items-center gap-2 px-1">
            <Bot className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
              style={{ color: "rgba(120,155,210,0.7)" }}>Atlas Workers</span>
            <span className="ml-auto text-[8px] font-mono" style={{ color: "rgba(80,100,150,0.55)" }}
              title="Specialist AI departments — all locked until execution is enabled">
              {WORKER_REGISTRY.length} REG
            </span>
          </div>
          <div className="px-1">
            <span className="text-[7px] font-mono" style={{ color: "rgba(60,80,120,0.4)" }}>
              Click a worker to inspect — all locked for execution
            </span>
          </div>
          {/* Charter + brain policy completeness */}
          {(() => {
            const cc  = charterCompleteness();
            const bp  = allBrainPoliciesAssigned(WORKER_REGISTRY.map(w => w.id));
            const allCharters = cc.complete === cc.total;
            const allBrains   = bp.assigned === bp.total;
            return (
              <div className="flex items-center gap-1.5 px-1 py-0.5 flex-wrap">
                <span className="text-[7px] font-mono font-bold px-1.5 py-0.5 rounded"
                  style={{
                    background: allCharters ? "rgba(74,222,128,0.07)" : "rgba(251,191,36,0.07)",
                    border:     allCharters ? "1px solid rgba(74,222,128,0.2)" : "1px solid rgba(251,191,36,0.2)",
                    color:      allCharters ? "rgba(74,222,128,0.75)" : "rgba(251,191,36,0.7)",
                  }}>
                  {cc.complete}/{cc.total} Charters
                </span>
                <span className="text-[7px] font-mono font-bold px-1.5 py-0.5 rounded"
                  style={{
                    background: allBrains ? "rgba(74,222,128,0.07)" : "rgba(251,191,36,0.07)",
                    border:     allBrains ? "1px solid rgba(74,222,128,0.2)" : "1px solid rgba(251,191,36,0.2)",
                    color:      allBrains ? "rgba(74,222,128,0.75)" : "rgba(251,191,36,0.7)",
                  }}>
                  {bp.assigned}/{bp.total} Brain Policies
                </span>
              </div>
            );
          })()}

          {/* Global worker readiness summary strip */}
          {(() => {
            const savedWorkerIds = new Set(reviewHistory.map(r => r.worker_id));
            const stats = [
              { val: String(assignedWorkerIds.size), label: "assigned", color: assignedWorkerIds.size > 0 ? "rgba(251,191,36,0.65)"  : "rgba(70,90,140,0.4)"  },
              { val: String(readyWorkerIds.size),    label: "approved", color: readyWorkerIds.size > 0    ? "rgba(74,222,128,0.7)"   : "rgba(70,90,140,0.4)"  },
              { val: String(savedWorkerIds.size),    label: "saved",    color: savedWorkerIds.size > 0    ? "rgba(96,165,250,0.65)"  : "rgba(70,90,140,0.4)"  },
              { val: "0",                            label: "active",   color: "rgba(248,113,113,0.45)"                                                        },
              { val: "17",                           label: "locked",   color: "rgba(248,113,113,0.4)"                                                         },
            ];
            return (
              <div className="flex items-center gap-0 px-1 py-1 rounded"
                style={{ background: "rgba(10,14,32,0.6)", border: "1px solid rgba(40,55,100,0.35)" }}>
                {stats.map((s, i) => (
                  <div key={s.label} className="flex-1 flex flex-col items-center py-0.5"
                    style={{ borderRight: i < stats.length - 1 ? "1px solid rgba(40,55,100,0.3)" : "none" }}>
                    <span className="text-[9px] font-mono font-bold leading-none" style={{ color: s.color }}>
                      {s.val}
                    </span>
                    <span className="text-[5.5px] font-mono uppercase leading-tight mt-0.5"
                      style={{ color: "rgba(60,80,130,0.6)" }}>
                      {s.label}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}

          <div id="atlas-workers" />
          <div className="space-y-1.5">
            {WORKER_REGISTRY.map((w, i) => (
              <WorkerCard
                key={w.id} w={w} index={i}
                speaking={w.id === "atlas" && isStreaming}
                onSelect={setSelectedWorker}
                assignmentState={
                  readyWorkerIds.has(w.id)    ? "ready"
                  : assignedWorkerIds.has(w.id) ? "pending"
                  : "none"
                }
              />
            ))}
          </div>

          {/* Thought stream ticker — shows processing line when command is active */}
          <div className="h-px mt-1" style={{ background: "rgba(50,65,110,0.4)" }} />
          <div className="px-1">
            <div className="text-[9px] font-mono uppercase tracking-widest mb-1.5"
              style={{ color: "rgba(80,100,150,0.6)" }}>Thought Stream</div>
            <ThoughtTicker
              processingLine={processing ? "Routing command through neural pathways..." : null}
            />
          </div>
        </div>

        {/* ═══ CENTER COLUMN ═══ */}
        <div className="flex-1 flex flex-col items-center justify-between py-4 px-6 gap-4 overflow-y-auto min-w-0">

          {/* ── Atlas Face ── */}
          <div className="flex flex-col items-center gap-3 flex-shrink-0">
            {/* Status line — ATLAS ONLINE / PROCESSING... / STREAMING... */}
            <div className="flex items-center gap-2">
              {(() => {
                const color = isStreaming ? "#22d3ee" : processing ? "#60a5fa" : "#4ade80";
                const text  = isStreaming ? "STREAMING..." : processing ? "PROCESSING..." : "ATLAS ONLINE";
                const tColor = isStreaming ? "rgba(100,230,255,0.92)" : processing ? "rgba(150,200,255,0.92)" : "rgba(140,185,255,0.75)";
                return (
                  <>
                    <div className="w-1.5 h-1.5 rounded-full led-pulse" style={{ color, backgroundColor: color }} />
                    <span className="text-xs font-mono tracking-[0.2em] uppercase"
                      style={{ color: tColor, transition: "color 0.3s ease" }}>
                      {text}
                    </span>
                    <div className="w-1.5 h-1.5 rounded-full led-pulse" style={{ color, backgroundColor: color }} />
                  </>
                );
              })()}
            </div>

            {/* Face presence — manages its own glow per state */}
            <AtlasFacePresence size={260} state={faceState} isSpeaking={voice.isTtsSpeaking || testMouthActive} previewCandidates={candidatePreview} />

            {/* Status badges below orb */}
            <div className="flex items-center gap-6">
              {[
                { icon: Shield,      label: "Approval Gate", val: "ARMED",     color: "#4ade80" },
                { icon: Zap,         label: "Mode",          val: "LOCAL",      color: "#60a5fa" },
                { icon: CheckCircle2,label: "External",      val: "BLOCKED",    color: "#f87171" },
              ].map(({ icon: Icon, label, val, color }) => (
                <div key={label} className="flex flex-col items-center gap-1">
                  <Icon className="w-3 h-3" style={{ color }} />
                  <span className="text-[9px] font-mono" style={{ color: "rgba(100,130,180,0.6)" }}>{label}</span>
                  <span className="text-[10px] font-mono font-bold" style={{ color }}>{val}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Center Pipeline Indicator ── */}
          <CenterPipelineIndicator
            missions={demoMode ? DEMO_MISSIONS : missions}
            activeDryRunBlueprint={activeDryRunBlueprint}
            pipelineMissions={pipelineMissions}
            archiveRecordCount={diagArchiveSummary.recordCount}
          />

          {/* ── Command Interface ── */}
          <div className="w-full flex-1 flex flex-col rounded-lg overflow-hidden panel-in"
            style={{
              background: "rgba(14,20,45,0.85)",
              border: "1px solid rgba(60,80,140,0.4)",
              backdropFilter: "blur(12px)",
              boxShadow: "0 0 40px rgba(40,70,180,0.1)",
              padding: "16px",
              maxHeight: "360px",
              minHeight: "240px",
              animationDelay: "200ms",
            }}>
            <CommandInterface
              onCommandSubmit={handleCommandSubmit}
              onStreamStart={handleStreamStart}
              onResponseReceived={handleResponseReceived}
              onStreamEnd={handleStreamEnd}
              onStreamChunk={handleStreamChunk}
              submitRef={commandSubmitRef}
              onExport={() => fireFeedEntry("System", "Chat exported locally")}
              onStop={handleStop}
              onModelChange={(label) => fireFeedEntry("System", `Model selection changed: ${label}`)}
              onInterrupt={() => {
                voiceRef.current?.cancelSpeech();
                speechBufferRef.current       = "";
                lastProcessedIndexRef.current = 0;
                if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
                setFaceState((prev) => prev === "speaking" ? "thinking" : prev);
              }}
              demoMode={demoMode}
            />
          </div>

          {/* ── Voice Mode strip ── */}
          <div className="w-full flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center gap-2.5 px-1 flex-wrap">
              <button
                onClick={() => voice.voiceState === "voice_off" ? voice.enable() : voice.disable()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-[10px] font-mono transition-all"
                style={{
                  background:  voice.voiceState !== "voice_off" ? "rgba(40,180,80,0.1)"  : "rgba(25,35,70,0.6)",
                  border:     `1px solid ${voice.voiceState !== "voice_off" ? "rgba(74,222,128,0.3)" : "rgba(70,90,150,0.3)"}`,
                  color:       voice.voiceState !== "voice_off" ? "#4ade80" : "rgba(140,170,220,0.6)",
                }}
                aria-label={voice.voiceState === "voice_off" ? "Enable voice mode" : "Disable voice mode"}
              >
                <Mic className="w-3 h-3" />
                {voice.voiceState === "voice_off" ? "Enable Voice" : "Voice ON"}
              </button>

              {/* Active voice state badge */}
              {voice.voiceState !== "voice_off" && voice.voiceState !== "unsupported" && voice.voiceState !== "permission_denied" && (
                <span className="text-[9px] font-mono tracking-wider animate-pulse px-1.5 py-0.5 rounded"
                  style={{
                    color:      voiceStateColor(voice.voiceState),
                    background: `${voiceStateColor(voice.voiceState)}12`,
                    border:     `1px solid ${voiceStateColor(voice.voiceState)}30`,
                  }}>
                  {voiceStateLabel(voice.voiceState)}
                </span>
              )}

              {/* Speaking indicator — shows queue + TTS state */}
              {(faceState === "speaking" || voice.isTtsSpeaking) && voice.voiceState !== "voice_off" && (
                <span className="text-[8px] font-mono px-1.5 py-0.5 rounded flex items-center gap-1"
                  style={{ color: "rgba(120,225,255,0.85)", background: "rgba(120,225,255,0.07)", border: "1px solid rgba(120,225,255,0.2)" }}>
                  <span className="w-1 h-1 rounded-full bg-current animate-pulse inline-block" />
                  SPEAKING{voice.queueLength > 1 ? ` +${voice.queueLength - 1}` : ""}
                </span>
              )}

              {/* Browser TTS / local planned badges — compact, only when voice on */}
              {voice.voiceState !== "voice_off" && voice.voiceState !== "unsupported" && (
                <span className="text-[7px] font-mono px-1 py-0.5 rounded"
                  style={{ color: "rgba(80,100,160,0.55)", border: "1px solid rgba(60,80,120,0.2)" }}>
                  browser TTS
                </span>
              )}
              {voice.voiceState !== "voice_off" && voice.voiceState !== "unsupported" && (
                <span className="text-[7px] font-mono px-1 py-0.5 rounded italic"
                  style={{ color: "rgba(255,160,60,0.35)", border: "1px solid rgba(255,160,60,0.12)" }}>
                  local: planned
                </span>
              )}

              {voice.voiceState === "unsupported" && (
                <span className="text-[9px] font-mono" style={{ color: "#f87171" }}>Browser not supported</span>
              )}
              {voice.voiceState === "permission_denied" && (
                <span className="text-[9px] font-mono" style={{ color: "#f87171" }}>Mic access denied</span>
              )}

              <button
                onClick={() => setShowVoiceDebug((v) => !v)}
                className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded transition-opacity"
                style={{
                  color:      showVoiceDebug ? "rgba(100,180,255,0.8)" : "rgba(60,80,130,0.4)",
                  border:     `1px solid ${showVoiceDebug ? "rgba(80,150,255,0.3)" : "rgba(50,65,100,0.2)"}`,
                  background: showVoiceDebug ? "rgba(60,100,220,0.08)" : "transparent",
                }}
                aria-label="Toggle voice diagnostics"
                title="Voice diagnostics"
              >
                DIAG
              </button>
            </div>

            {/* Live transcript line — visible when actively listening */}
            {(voice.voiceState === "command_listening" || voice.voiceState === "wake_listening") && voice.interimTranscript && (
              <div className="px-2 py-1 rounded text-[9px] font-mono italic truncate"
                style={{
                  background: "rgba(34,200,180,0.05)",
                  border:     "1px solid rgba(34,200,180,0.18)",
                  color:      "rgba(34,200,180,0.75)",
                }}>
                &ldquo;{voice.interimTranscript}&rdquo;
              </div>
            )}
          </div>

          {/* ── Voice diagnostics panel ── */}
          {showVoiceDebug && (
            <div className="w-full px-2 py-2 rounded shrink-0"
              style={{
                background: "rgba(8,12,32,0.8)",
                border:     "1px solid rgba(50,80,160,0.25)",
                fontSize:   "9px",
                fontFamily: "'JetBrains Mono', monospace",
              }}>
              <div className="flex items-center gap-2 mb-1.5" style={{ color: "rgba(80,120,200,0.6)" }}>
                <span className="font-bold tracking-wider">VOICE DIAGNOSTICS</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-1.5">
                <div className="flex gap-1.5">
                  <span style={{ color: "rgba(70,90,140,0.5)" }}>API:</span>
                  <span style={{ color: voice.isSupported ? "#4ade80" : "#f87171" }}>
                    {voice.isSupported ? "SUPPORTED" : "NOT SUPPORTED"}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <span style={{ color: "rgba(70,90,140,0.5)" }}>Mic:</span>
                  <span style={{ color: voice.micPermission === "granted" ? "#4ade80" : voice.micPermission === "denied" ? "#f87171" : "#fbbf24" }}>
                    {voice.micPermission.toUpperCase()}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <span style={{ color: "rgba(70,90,140,0.5)" }}>State:</span>
                  <span style={{ color: voiceStateColor(voice.voiceState) }}>
                    {voice.voiceState.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <span style={{ color: "rgba(70,90,140,0.5)" }}>Mode:</span>
                  <span style={{ color: "rgba(140,180,255,0.65)" }}>
                    {VOICE_PROVIDER}
                  </span>
                </div>
              </div>
              <div className="flex gap-1.5 truncate">
                <span style={{ color: "rgba(70,90,140,0.5)" }}>Live:</span>
                <span style={{ color: "#22d3ee", fontStyle: "italic" }} className="truncate">
                  {voice.interimTranscript || "—"}
                </span>
              </div>
              <div className="flex gap-1.5 truncate mt-0.5">
                <span style={{ color: "rgba(70,90,140,0.5)" }}>Last:</span>
                <span style={{ color: "rgba(160,200,255,0.7)" }} className="truncate">
                  {voice.lastTranscript || "—"}
                </span>
              </div>
              {voice.lastError && (
                <div className="flex gap-1.5 mt-0.5">
                  <span style={{ color: "rgba(70,90,140,0.5)" }}>Err:</span>
                  <span style={{ color: "#f87171" }}>{voice.lastError}</span>
                </div>
              )}
              <div className="mt-1.5 pt-1" style={{ borderTop: "1px solid rgba(40,60,120,0.3)", color: "rgba(60,80,130,0.5)" }}>
                Say "Hi Atlas" to wake · then speak your command
              </div>

              {/* ── VOICE LATENCY diagnostics ── */}
              <div className="mt-2 pt-1.5" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">VOICE LATENCY</span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>Last cmd:</span>
                    <span style={{ color: "rgba(140,180,255,0.65)" }}>
                      {lastCommandAt ? new Date(lastCommandAt).toISOString().slice(11, 23) : "—"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>Ack→queue:</span>
                    <span style={{ color: "rgba(140,180,255,0.65)" }}>
                      {lastAckQueuedMs !== null ? `${lastAckQueuedMs}ms` : "—"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>TTS start:</span>
                    <span style={{ color: voice.lastTtsStartDelayMs !== null && voice.lastTtsStartDelayMs > 500 ? "#fbbf24" : "rgba(140,180,255,0.65)" }}>
                      {voice.lastTtsStartDelayMs !== null ? `${voice.lastTtsStartDelayMs}ms` : "—"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>Utterance:</span>
                    <span style={{ color: "rgba(140,180,255,0.65)" }}>
                      {voice.lastUtteranceDurationMs !== null ? `${voice.lastUtteranceDurationMs}ms` : "—"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>Queue len:</span>
                    <span style={{ color: voice.queueLength > 0 ? "#4ade80" : "rgba(140,180,255,0.65)" }}>
                      {voice.queueLength}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>Cancelled:</span>
                    <span style={{ color: "rgba(140,180,255,0.65)" }}>
                      {voice.lastCancelAt ? new Date(voice.lastCancelAt).toISOString().slice(11, 23) : "—"}
                    </span>
                  </div>
                </div>
              </div>

              {/* ── Test controls ── */}
              <div className="mt-2 pt-1.5 flex items-center gap-2 flex-wrap" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <span style={{ color: "rgba(60,80,130,0.5)" }}>Tests:</span>
                {/* Test Speaking State — triggers speaking rings/glow only, no deformation, no AI, no TTS */}
                <button
                  onClick={() => {
                    if (testMouthTimerRef.current) clearTimeout(testMouthTimerRef.current);
                    setTestMouthActive(true);
                    setFaceState("speaking");
                    testMouthTimerRef.current = setTimeout(() => {
                      setTestMouthActive(false);
                      setFaceState("idle");
                    }, 2000);
                  }}
                  className="px-2 py-0.5 rounded text-[8px] font-mono transition-opacity hover:opacity-100"
                  style={{
                    background: testMouthActive ? "rgba(120,225,255,0.15)" : "rgba(40,60,120,0.3)",
                    border:     `1px solid ${testMouthActive ? "rgba(120,225,255,0.4)" : "rgba(60,80,130,0.3)"}`,
                    color:      testMouthActive ? "rgba(120,225,255,0.9)" : "rgba(100,140,200,0.6)",
                  }}
                >
                  {testMouthActive ? "● SPEAKING" : "Test Speaking"}
                </button>
                {/* Test TTS — browser speech synthesis, no AI, no paid provider */}
                <button
                  onClick={() => voice.enqueueSpeech("Atlas voice test. One, two, three.")}
                  className="px-2 py-0.5 rounded text-[8px] font-mono transition-opacity hover:opacity-100"
                  style={{ background: "rgba(40,60,120,0.3)", border: "1px solid rgba(60,80,130,0.3)", color: "rgba(100,140,200,0.6)" }}
                >
                  Test TTS
                </button>
                {/* Clear Queue */}
                <button
                  onClick={() => voice.cancelSpeech()}
                  className="px-2 py-0.5 rounded text-[8px] font-mono transition-opacity hover:opacity-100"
                  style={{ background: "rgba(60,20,20,0.4)", border: "1px solid rgba(130,50,50,0.3)", color: "rgba(200,90,90,0.65)" }}
                >
                  Clear Queue
                </button>
              </div>

              {/* ── Face expression tests — visual only, 2s each, no AI/TTS ── */}
              <div className="mt-2 pt-1.5" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-2 mb-1.5" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">FACE TESTS</span>
                  <span className="italic" style={{ color: "rgba(60,80,120,0.4)", fontSize: "7px" }}>2s each — no AI, no TTS</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {([
                    { label: "Speaking",  state: "speaking"  as const, bg: "rgba(20,160,220,0.12)",  border: "rgba(20,160,220,0.3)",  color: "rgba(120,210,255,0.8)" },
                    { label: "Listening", state: "listening" as const, bg: "rgba(20,200,160,0.10)",  border: "rgba(20,200,160,0.3)",  color: "rgba(40,210,185,0.8)"  },
                    { label: "Thinking",  state: "thinking"  as const, bg: "rgba(60,100,220,0.10)",  border: "rgba(60,100,220,0.28)", color: "rgba(120,170,255,0.8)" },
                    { label: "Alert",     state: "alert"     as const, bg: "rgba(220,120,20,0.10)",  border: "rgba(220,120,20,0.3)",  color: "rgba(255,160,60,0.8)"  },
                    { label: "Idle",      state: "idle"      as const, bg: "rgba(40,60,120,0.3)",    border: "rgba(60,80,130,0.3)",   color: "rgba(100,140,200,0.6)" },
                  ] as { label: string; state: import("@/components/atlas/atlas-face-presence").FaceState; bg: string; border: string; color: string }[]).map(({ label, state, bg, border, color }) => (
                    <button
                      key={state}
                      onClick={() => {
                        if (testMouthTimerRef.current) clearTimeout(testMouthTimerRef.current);
                        const isSpeaking = state === "speaking";
                        if (isSpeaking) setTestMouthActive(true);
                        setFaceState(state);
                        testMouthTimerRef.current = setTimeout(() => {
                          setTestMouthActive(false);
                          setFaceState("idle");
                        }, 2000);
                      }}
                      className="px-1.5 py-0.5 rounded text-[8px] font-mono transition-opacity hover:opacity-100"
                      style={{ background: bg, border: `1px solid ${border}`, color }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Avatar Status ── */}
              <div className="mt-2 pt-1.5" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-2 mb-1.5" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">AVATAR STATUS</span>
                  <span className="px-1 rounded" style={{
                    background: "rgba(60,220,140,0.08)",
                    color:      "rgba(60,220,140,0.65)",
                    border:     "1px solid rgba(60,220,140,0.2)",
                    fontSize:   "7px",
                  }}>
                    COMPOSITOR
                  </span>
                  <span className="px-1 rounded" style={{
                    background: "rgba(200,140,40,0.08)",
                    color:      "rgba(200,160,60,0.7)",
                    border:     "1px solid rgba(180,130,40,0.2)",
                    fontSize:   "7px",
                  }}>
                    PARKED
                  </span>
                </div>
                <div className="mb-1.5 px-1.5 py-1 rounded" style={{
                  background: "rgba(200,140,40,0.06)",
                  border:     "1px solid rgba(180,130,40,0.15)",
                  color:      "rgba(180,150,70,0.65)",
                  fontSize:   "7.5px",
                  fontStyle:  "italic",
                }}>
                  Avatar rigging parked — two candidate packs rejected. Atlas clean static face is active. Rigging resumes when specialist-designed assets are ready. No action required.
                </div>

                {/* System status grid */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1.5">
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>renderer:</span>
                    <span style={{ color: "rgba(60,220,140,0.65)", fontStyle: "italic" }}>rigged compositor</span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>mode:</span>
                    <span style={{ color: "rgba(100,160,255,0.65)", fontStyle: "italic" }}>
                      {AVATAR_ANIMATION_MODE}
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>TTS:</span>
                    <span style={{ color: voice.isTtsSpeaking ? "rgba(60,220,140,0.75)" : "rgba(80,100,150,0.45)" }}>
                      {voice.isTtsSpeaking ? "speaking" : "idle"}
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>lip sync active:</span>
                    <span style={{ color: ATLAS_AVATAR_MINIMUM_READINESS.readyForBasicLipSync ? "rgba(60,220,140,0.75)" : "rgba(255,100,100,0.5)" }}>
                      {ATLAS_AVATAR_MINIMUM_READINESS.readyForBasicLipSync ? "YES" : "NO"}
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>waveform:</span>
                    <span style={{ color: "rgba(60,220,140,0.65)", fontStyle: "italic" }}>active</span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>state rings:</span>
                    <span style={{ color: "rgba(60,220,140,0.65)", fontStyle: "italic" }}>active</span>
                  </div>
                </div>

                {/* ── Minimum readiness checklist ── */}
                <div className="pt-1.5 mb-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.3)" }}>
                  <div className="text-[7px] font-mono mb-1" style={{ color: "rgba(80,120,200,0.45)" }}>MINIMUM ASSET READINESS</div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                    {([
                      {
                        label: "base face",
                        ready: ATLAS_AVATAR_MINIMUM_READINESS.hasBaseFace,
                        detail: ATLAS_AVATAR_MINIMUM_READINESS.hasBaseFace ? "available" : "missing",
                      },
                      {
                        label: "basic lip sync",
                        ready: ATLAS_AVATAR_MINIMUM_READINESS.readyForBasicLipSync,
                        detail: `${ATLAS_AVATAR_ASSET_STATUS.mouthShapeCount}/3`,
                      },
                      {
                        label: "blink",
                        ready: ATLAS_AVATAR_MINIMUM_READINESS.readyForBlink,
                        detail: `${ATLAS_AVATAR_ASSET_STATUS.eyeShapeCount}/2`,
                      },
                      {
                        label: "thinking expr",
                        ready: ATLAS_AVATAR_MINIMUM_READINESS.readyForThinkingExpression,
                        detail: `${ATLAS_AVATAR_ASSET_STATUS.browShapeCount}/2`,
                      },
                      {
                        label: "full viseme set",
                        ready: ATLAS_AVATAR_MINIMUM_READINESS.visemeSetCount === ATLAS_AVATAR_MINIMUM_READINESS.visemeSetTotal,
                        detail: `${ATLAS_AVATAR_MINIMUM_READINESS.visemeSetCount}/${ATLAS_AVATAR_MINIMUM_READINESS.visemeSetTotal}`,
                      },
                    ] as { label: string; ready: boolean; detail: string }[]).map(({ label, ready, detail }) => (
                      <div key={label} className="flex gap-1.5 items-center">
                        <span style={{ color: ready ? "rgba(60,220,140,0.65)" : "rgba(255,100,100,0.45)", flexShrink: 0 }}>
                          {ready ? "✓" : "✗"}
                        </span>
                        <span style={{ color: "rgba(70,90,140,0.5)" }}>{label}</span>
                        <span style={{ color: ready ? "rgba(60,220,140,0.45)" : "rgba(80,90,110,0.4)", marginLeft: "auto" }}>
                          {detail}
                        </span>
                      </div>
                    ))}
                  </div>
                  {ATLAS_AVATAR_MINIMUM_READINESS.nextRequiredAsset && (
                    <div className="mt-1 pt-1" style={{ borderTop: "1px solid rgba(30,45,80,0.3)" }}>
                      <span style={{ color: "rgba(70,90,140,0.45)" }}>next: </span>
                      <span style={{ color: "rgba(255,160,60,0.7)", fontFamily: "monospace" }}>
                        {ATLAS_AVATAR_MINIMUM_READINESS.nextRequiredAsset}
                      </span>
                    </div>
                  )}
                </div>

                {/* ── Rigged Asset Preview — layer stack ── */}
                <div className="pt-1.5 mb-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.3)" }}>
                  <div className="text-[7px] font-mono mb-1" style={{ color: "rgba(80,120,200,0.45)" }}>LAYER STACK PREVIEW</div>
                  {([
                    {
                      n: 0,
                      label: "Base face",
                      path: ATLAS_AVATAR_MANIFEST.baseFace.path,
                      exists: ATLAS_AVATAR_MANIFEST.baseFace.exists,
                      note: "always rendered",
                    },
                    {
                      n: 1,
                      label: "Mouth",
                      path: "/atlas/rigged/mouth/mouth_*.png",
                      exists: ATLAS_AVATAR_ASSET_STATUS.mouthShapeCount > 0,
                      note: `${ATLAS_AVATAR_ASSET_STATUS.mouthShapeCount}/${ATLAS_AVATAR_ASSET_STATUS.mouthShapeTotal} shapes`,
                    },
                    {
                      n: 2,
                      label: "Eyes",
                      path: "/atlas/rigged/eyes/eyes_*.png",
                      exists: ATLAS_AVATAR_ASSET_STATUS.eyeShapeCount > 0,
                      note: `${ATLAS_AVATAR_ASSET_STATUS.eyeShapeCount}/${ATLAS_AVATAR_ASSET_STATUS.eyeShapeTotal} shapes`,
                    },
                    {
                      n: 3,
                      label: "Brows",
                      path: "/atlas/rigged/brows/brow_*.png",
                      exists: ATLAS_AVATAR_ASSET_STATUS.browShapeCount > 0,
                      note: `${ATLAS_AVATAR_ASSET_STATUS.browShapeCount}/${ATLAS_AVATAR_ASSET_STATUS.browShapeTotal} shapes`,
                    },
                    {
                      n: 4,
                      label: "Expressions",
                      path: "/atlas/rigged/expressions/*.png",
                      exists: false,
                      note: "0/2 shapes",
                    },
                  ] as { n: number; label: string; path: string; exists: boolean; note: string }[]).map(({ n, label, path, exists, note }) => (
                    <div key={n} className="flex items-center gap-1.5 py-0.5"
                      style={{ borderBottom: "1px solid rgba(30,40,70,0.2)" }}>
                      <span style={{ color: "rgba(50,65,100,0.4)", width: 10, flexShrink: 0 }}>{n}</span>
                      <span style={{
                        color: exists ? "rgba(60,220,140,0.6)" : "rgba(255,100,100,0.4)",
                        width: 10,
                        flexShrink: 0,
                      }}>
                        {exists ? "●" : "○"}
                      </span>
                      <span style={{ color: exists ? "rgba(120,160,220,0.7)" : "rgba(70,85,120,0.5)", flex: 1 }}>
                        {label}
                      </span>
                      <span style={{ color: "rgba(50,65,100,0.4)", fontFamily: "monospace", fontSize: "7px" }}>
                        {note}
                      </span>
                      {!exists && (
                        <span className="px-0.5 rounded" style={{
                          background: "rgba(200,60,60,0.08)",
                          color:      "rgba(200,80,80,0.5)",
                          border:     "1px solid rgba(180,50,50,0.15)",
                          fontSize:   "6px",
                        }}>MISSING</span>
                      )}
                    </div>
                  ))}
                  <div className="mt-1 flex items-center justify-between">
                    <span style={{ color: "rgba(50,65,100,0.4)", fontStyle: "italic" }}>
                      {ATLAS_AVATAR_MINIMUM_READINESS.missingMinimumAssets.length} minimum assets missing
                    </span>
                    <span style={{ color: "rgba(40,55,90,0.45)", fontFamily: "monospace", fontSize: "7px" }}>
                      npm run validate:avatar-assets
                    </span>
                  </div>
                </div>

                {/* ── Safe rig test controls ── */}
                <div className="pt-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.3)" }}>
                  <div className="text-[7px] font-mono mb-1" style={{ color: "rgba(80,120,200,0.45)" }}>RIG TESTS — asset-gated</div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      {
                        label:    "Mouth Closed",
                        enabled:  ATLAS_AVATAR_MANIFEST.mouth.closed.exists,
                        tooltip:  ATLAS_AVATAR_MANIFEST.mouth.closed.exists
                                    ? "Test mouth closed shape" : "Asset missing: mouth_closed.png",
                      },
                      {
                        label:    "Mouth Open Sm",
                        enabled:  ATLAS_AVATAR_MANIFEST.mouth.openSmall.exists,
                        tooltip:  ATLAS_AVATAR_MANIFEST.mouth.openSmall.exists
                                    ? "Test mouth open small" : "Asset missing: mouth_open_small.png",
                      },
                      {
                        label:    "Mouth Open Md",
                        enabled:  ATLAS_AVATAR_MANIFEST.mouth.openMedium.exists,
                        tooltip:  ATLAS_AVATAR_MANIFEST.mouth.openMedium.exists
                                    ? "Test mouth open medium" : "Asset missing: mouth_open_medium.png",
                      },
                      {
                        label:    "Blink",
                        enabled:  ATLAS_AVATAR_MINIMUM_READINESS.readyForBlink,
                        tooltip:  ATLAS_AVATAR_MINIMUM_READINESS.readyForBlink
                                    ? "Test blink cycle" : "Asset missing: eyes_open.png + eyes_closed.png",
                      },
                      {
                        label:    "Thinking Brow",
                        enabled:  ATLAS_AVATAR_MANIFEST.brows.thinking.exists,
                        tooltip:  ATLAS_AVATAR_MANIFEST.brows.thinking.exists
                                    ? "Test thinking brow" : "Asset missing: brow_thinking.png",
                      },
                    ] as { label: string; enabled: boolean; tooltip: string }[]).map(({ label, enabled, tooltip }) => (
                      <button
                        key={label}
                        disabled={!enabled}
                        title={tooltip}
                        className="px-1.5 py-0.5 rounded text-[8px] font-mono"
                        style={{
                          background:  enabled ? "rgba(60,100,220,0.12)" : "rgba(20,28,55,0.4)",
                          border:      `1px solid ${enabled ? "rgba(80,130,255,0.25)" : "rgba(40,55,90,0.2)"}`,
                          color:       enabled ? "rgba(120,170,255,0.8)" : "rgba(50,65,100,0.4)",
                          cursor:      enabled ? "pointer" : "not-allowed",
                          opacity:     enabled ? 1 : 0.5,
                        }}
                      >
                        {label}
                        {!enabled && (
                          <span style={{ marginLeft: 4, color: "rgba(200,80,80,0.5)", fontSize: "6px" }}>
                            ✗
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  {ATLAS_AVATAR_MINIMUM_READINESS.missingMinimumAssets.length > 0 && (
                    <div className="mt-1" style={{ color: "rgba(255,160,60,0.5)", fontStyle: "italic" }}>
                      Drop assets in /public/atlas/rigged/ to unlock
                    </div>
                  )}
                </div>
              </div>

              {/* ── Candidate Assets ── */}
              <div className="mt-2 pt-1.5" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-2 mb-1.5" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">CANDIDATE ASSETS</span>
                  <span className="px-1 rounded" style={{
                    background: "rgba(255,160,60,0.10)",
                    color:      "rgba(255,160,60,0.75)",
                    border:     "1px solid rgba(255,160,60,0.25)",
                    fontSize:   "7px",
                    fontWeight: 700,
                    letterSpacing: "0.05em",
                  }}>CANDIDATE PREVIEW — NOT APPROVED</span>
                </div>

                {/* ── Rejection banner — shown when no approved candidates and a rejection exists ── */}
                {ATLAS_AVATAR_CANDIDATE_READINESS.totalCandidateCount === 0 && LAST_CANDIDATE_PACK_REJECTION !== null && (
                  <div className="mb-1.5 p-1.5 rounded" style={{
                    background: "rgba(200,60,60,0.07)",
                    border:     "1px solid rgba(200,80,80,0.22)",
                  }}>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span style={{ color: "rgba(220,80,80,0.8)", fontSize: "8px", fontWeight: 700 }}>
                        ✗ LAST PACK REJECTED
                      </span>
                      <span style={{ color: "rgba(150,60,60,0.6)", fontSize: "7px" }}>
                        {LAST_CANDIDATE_PACK_REJECTION.date}
                      </span>
                    </div>
                    <div className="mb-0.5" style={{ color: "rgba(180,80,80,0.7)", fontStyle: "italic", fontSize: "7px" }}>
                      {LAST_CANDIDATE_PACK_REJECTION.packName}
                    </div>
                    {LAST_CANDIDATE_PACK_REJECTION.reasons.map((r) => (
                      <div key={r} className="flex gap-1 items-start">
                        <span style={{ color: "rgba(180,60,60,0.55)", flexShrink: 0, fontSize: "7px" }}>–</span>
                        <span style={{ color: "rgba(150,80,80,0.6)", fontSize: "7px" }}>{r}</span>
                      </div>
                    ))}
                    <div className="mt-1" style={{ color: "rgba(220,80,80,0.55)", fontWeight: 600, fontSize: "7px" }}>
                      {LAST_CANDIDATE_PACK_REJECTION.decision}
                    </div>
                    <div className="mt-0.5" style={{ color: "rgba(100,60,60,0.45)", fontStyle: "italic", fontSize: "7px" }}>
                      No approved candidates loaded — preview toggle has no effect
                    </div>
                  </div>
                )}

                {/* Candidate folder status + counts */}
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1.5">
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>folder:</span>
                    <span style={{ color: "rgba(100,140,200,0.55)", fontFamily: "monospace", fontSize: "8px" }}>
                      rigged-candidates/
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>preview mode:</span>
                    <span style={{ color: candidatePreview ? "rgba(255,160,60,0.9)" : "rgba(80,100,150,0.45)" }}>
                      {candidatePreview ? "ON" : "off"}
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>mouth candidates:</span>
                    <span style={{ color: ATLAS_AVATAR_CANDIDATE_READINESS.candidateMouthCount > 0 ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.45)" }}>
                      {ATLAS_AVATAR_CANDIDATE_READINESS.candidateMouthCount}/3
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>eye candidates:</span>
                    <span style={{ color: ATLAS_AVATAR_CANDIDATE_READINESS.candidateEyeCount > 0 ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.45)" }}>
                      {ATLAS_AVATAR_CANDIDATE_READINESS.candidateEyeCount}/2
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>brow candidates:</span>
                    <span style={{ color: ATLAS_AVATAR_CANDIDATE_READINESS.candidateBrowCount > 0 ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.45)" }}>
                      {ATLAS_AVATAR_CANDIDATE_READINESS.candidateBrowCount}/2
                    </span>
                  </div>
                  <div className="flex gap-1.5 items-center">
                    <span style={{ color: "rgba(70,90,140,0.5)" }}>total:</span>
                    <span style={{ color: ATLAS_AVATAR_CANDIDATE_READINESS.totalCandidateCount > 0 ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.45)" }}>
                      {ATLAS_AVATAR_CANDIDATE_READINESS.totalCandidateCount}/7
                    </span>
                  </div>
                </div>

                {/* Candidate layer stack */}
                <div className="pt-1.5 mb-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.3)" }}>
                  <div className="text-[7px] font-mono mb-1" style={{ color: "rgba(80,120,200,0.45)" }}>CANDIDATE LAYER STACK</div>
                  {([
                    {
                      n: 0,
                      label: "Base face",
                      note: "always production",
                      ready: true,
                    },
                    {
                      n: 1,
                      label: "Mouth (candidate)",
                      note: `${ATLAS_AVATAR_CANDIDATE_READINESS.candidateMouthCount}/3`,
                      ready: ATLAS_AVATAR_CANDIDATE_READINESS.readyForCandidateLipSync,
                    },
                    {
                      n: 2,
                      label: "Eyes (candidate)",
                      note: `${ATLAS_AVATAR_CANDIDATE_READINESS.candidateEyeCount}/2`,
                      ready: ATLAS_AVATAR_CANDIDATE_READINESS.readyForCandidateBlink,
                    },
                    {
                      n: 3,
                      label: "Brows (candidate)",
                      note: `${ATLAS_AVATAR_CANDIDATE_READINESS.candidateBrowCount}/2`,
                      ready: ATLAS_AVATAR_CANDIDATE_READINESS.readyForCandidateBrow,
                    },
                  ] as { n: number; label: string; note: string; ready: boolean }[]).map(({ n, label, note, ready }) => (
                    <div key={n} className="flex items-center gap-1.5 py-0.5"
                      style={{ borderBottom: "1px solid rgba(30,40,70,0.2)" }}>
                      <span style={{ color: "rgba(50,65,100,0.4)", width: 10, flexShrink: 0 }}>{n}</span>
                      <span style={{
                        color: ready ? "rgba(255,160,60,0.7)" : "rgba(80,100,150,0.35)",
                        width: 10,
                        flexShrink: 0,
                      }}>
                        {ready ? "●" : "○"}
                      </span>
                      <span style={{ color: ready ? "rgba(200,140,80,0.7)" : "rgba(70,85,120,0.5)", flex: 1 }}>
                        {label}
                      </span>
                      <span style={{ color: "rgba(50,65,100,0.4)", fontFamily: "monospace", fontSize: "7px" }}>
                        {note}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Preview toggle + test controls */}
                <div className="pt-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.3)" }}>
                  <div className="text-[7px] font-mono mb-1.5" style={{ color: "rgba(80,120,200,0.45)" }}>CANDIDATE PREVIEW CONTROLS</div>
                  <div className="flex flex-wrap gap-1.5">

                    {/* Preview toggle */}
                    <button
                      onClick={() => setCandidatePreview(v => !v)}
                      className="px-1.5 py-0.5 rounded text-[8px] font-mono"
                      style={{
                        background: candidatePreview ? "rgba(255,140,40,0.18)" : "rgba(40,60,120,0.3)",
                        border:     `1px solid ${candidatePreview ? "rgba(255,160,60,0.4)" : "rgba(60,80,130,0.3)"}`,
                        color:      candidatePreview ? "rgba(255,160,60,0.9)" : "rgba(100,140,200,0.6)",
                        cursor:     "pointer",
                      }}
                    >
                      {candidatePreview ? "● PREVIEW ON" : "Preview OFF"}
                    </button>

                    {/* Candidate rig tests — gated on candidateExists */}
                    {([
                      {
                        label:   "Test Cand Mouth",
                        enabled: ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.closed.candidateExists,
                        tooltip: ATLAS_AVATAR_CANDIDATE_MANIFEST.mouth.closed.candidateExists
                                   ? "Test candidate mouth closed" : "candidateExists:false — mouth_closed.png not flagged",
                      },
                      {
                        label:   "Test Cand Blink",
                        enabled: ATLAS_AVATAR_CANDIDATE_READINESS.readyForCandidateBlink,
                        tooltip: ATLAS_AVATAR_CANDIDATE_READINESS.readyForCandidateBlink
                                   ? "Test candidate blink" : "candidateExists:false — eyes_open + eyes_closed not flagged",
                      },
                      {
                        label:   "Test Cand Brow",
                        enabled: ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.thinking.candidateExists,
                        tooltip: ATLAS_AVATAR_CANDIDATE_MANIFEST.brows.thinking.candidateExists
                                   ? "Test candidate thinking brow" : "candidateExists:false — brow_thinking.png not flagged",
                      },
                    ] as { label: string; enabled: boolean; tooltip: string }[]).map(({ label, enabled, tooltip }) => (
                      <button
                        key={label}
                        disabled={!enabled}
                        title={tooltip}
                        className="px-1.5 py-0.5 rounded text-[8px] font-mono"
                        style={{
                          background: enabled ? "rgba(255,140,40,0.10)" : "rgba(20,28,55,0.4)",
                          border:     `1px solid ${enabled ? "rgba(255,160,60,0.25)" : "rgba(40,55,90,0.2)"}`,
                          color:      enabled ? "rgba(255,160,60,0.8)" : "rgba(50,65,100,0.4)",
                          cursor:     enabled ? "pointer" : "not-allowed",
                          opacity:    enabled ? 1 : 0.5,
                        }}
                      >
                        {label}
                        {!enabled && (
                          <span style={{ marginLeft: 4, color: "rgba(200,80,80,0.5)", fontSize: "6px" }}>✗</span>
                        )}
                      </button>
                    ))}

                    {/* Reset */}
                    {candidatePreview && (
                      <button
                        onClick={() => setCandidatePreview(false)}
                        className="px-1.5 py-0.5 rounded text-[8px] font-mono"
                        style={{
                          background: "rgba(200,60,60,0.10)",
                          border:     "1px solid rgba(200,80,80,0.25)",
                          color:      "rgba(200,100,100,0.7)",
                          cursor:     "pointer",
                        }}
                      >
                        Reset Preview
                      </button>
                    )}
                  </div>

                  {/* Visual approval checklist */}
                  <div className="mt-1.5 pt-1.5" style={{ borderTop: "1px solid rgba(40,60,80,0.2)" }}>
                    <div className="text-[7px] font-mono mb-1" style={{ color: "rgba(80,120,200,0.35)" }}>VISUAL APPROVAL CHECKLIST</div>
                    {([
                      "Transparent outside feature area",
                      "398×380 px confirmed",
                      "Aligned to base face coordinates",
                      "No rectangles / capsule shapes",
                      "Holographic cyan/navy palette",
                      "Dean visually approved",
                    ]).map((item) => (
                      <div key={item} className="flex gap-1.5 items-center py-0.5">
                        <span style={{ color: "rgba(80,100,150,0.35)", flexShrink: 0 }}>○</span>
                        <span style={{ color: "rgba(60,80,120,0.45)" }}>{item}</span>
                      </div>
                    ))}
                    <div className="mt-1" style={{ color: "rgba(255,160,60,0.4)", fontStyle: "italic" }}>
                      All checks pass → set candidateExists:true → set exists:true
                    </div>
                  </div>
                  <div className="mt-1" style={{ color: "rgba(50,70,110,0.45)", fontFamily: "monospace", fontSize: "7px" }}>
                    /public/atlas/rigged-candidates/
                  </div>
                </div>

                {/* Workbench link */}
                <div className="mt-2 pt-2" style={{ borderTop: "1px solid rgba(40,60,80,0.25)" }}>
                  <a
                    href="/avatar-workbench"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 w-fit"
                    style={{ textDecoration: "none" }}
                  >
                    <span className="px-2 py-1 rounded text-[9px] font-mono"
                      style={{
                        background: "rgba(60,100,220,0.10)",
                        border:     "1px solid rgba(60,100,220,0.25)",
                        color:      "rgba(100,150,255,0.75)",
                        cursor:     "pointer",
                      }}
                    >
                      ↗ Open Asset Workbench
                    </span>
                    <span style={{ color: "rgba(50,70,110,0.4)", fontSize: "7px" }}>
                      /avatar-workbench
                    </span>
                  </a>
                </div>
              </div>

              {/* Local Voice Architecture — planned, not installed */}
              <div className="mt-2 pt-2" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-2 mb-1" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">LOCAL VOICE ARCHITECTURE</span>
                  <span className="px-1 rounded" style={{ background: "rgba(255,160,60,0.1)", color: "rgba(255,160,60,0.55)", border: "1px solid rgba(255,160,60,0.2)", fontSize: "8px" }}>PLANNED</span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                  {[
                    { label: "Local STT",      status: "planned" },
                    { label: "Local TTS",      status: "planned" },
                    { label: "Whisper.cpp",    status: "planned" },
                    { label: "Piper TTS",      status: "planned" },
                    { label: "macOS say",      status: "optional" },
                  ].map(({ label, status }) => (
                    <div key={label} className="flex gap-1.5 items-center">
                      <span style={{ color: "rgba(70,90,140,0.5)" }}>{label}:</span>
                      <span style={{
                        color: status === "optional" ? "rgba(140,170,220,0.4)" : "rgba(255,160,60,0.50)",
                        fontStyle: "italic",
                      }}>
                        {status}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-1" style={{ color: "rgba(50,70,110,0.45)", fontStyle: "italic" }}>
                  All local voice systems are planned — not installed or active
                </div>
              </div>

              {/* Mission Concept Archive */}
              <div className="mt-2 pt-2" style={{ borderTop: "1px solid rgba(40,60,120,0.3)" }}>
                <div className="flex items-center gap-1.5 mb-1.5" style={{ color: "rgba(80,120,200,0.5)" }}>
                  <span className="font-bold tracking-wider">MISSION CONCEPT ARCHIVE</span>
                  <span className="px-1 rounded" style={{ background: "rgba(80,120,200,0.08)", color: "rgba(100,150,220,0.5)", border: "1px solid rgba(80,120,200,0.2)", fontSize: "8px" }}>LOCAL ONLY</span>
                  <span className="px-1 rounded" style={{ background: "rgba(80,120,200,0.06)", color: "rgba(100,150,220,0.45)", border: "1px solid rgba(80,120,200,0.15)", fontSize: "8px" }}>READ ONLY REVIEW</span>
                  <span className="px-1 rounded" style={{ background: "rgba(50,10,10,0.1)", color: "rgba(248,113,113,0.5)", border: "1px solid rgba(248,113,113,0.15)", fontSize: "8px" }}>NO EXECUTION</span>
                </div>

                {archiveReviewRecord && (
                  <div className="mb-1.5 px-1.5 py-1 rounded" style={{ background: "rgba(160,120,255,0.06)", border: "1px solid rgba(160,120,255,0.15)" }}>
                    <div className="flex gap-1.5 items-center">
                      <span style={{ color: "rgba(140,100,220,0.55)" }}>Reviewing:</span>
                      <span className="flex-1 truncate" style={{ color: "rgba(200,175,255,0.75)", fontSize: "8px" }}>{archiveReviewRecord.conceptName}</span>
                    </div>
                    <div className="flex gap-3 mt-0.5">
                      <div className="flex gap-1 items-center">
                        <span style={{ color: "rgba(140,100,220,0.5)" }}>Mode:</span>
                        <span style={{ color: "rgba(180,155,240,0.65)" }}>READ ONLY</span>
                      </div>
                      <div className="flex gap-1 items-center">
                        <span style={{ color: "rgba(140,100,220,0.5)" }}>Active session untouched:</span>
                        <span style={{ color: "rgba(74,222,128,0.6)" }}>YES</span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1.5">
                  {[
                    { label: "Records",     value: `${diagArchiveSummary.recordCount} / ${ARCHIVE_MAX_RECORDS}`, color: "rgba(100,150,220,0.7)" },
                    { label: "Avg Score",   value: `${diagArchiveSummary.averageReadinessScore}%`,               color: "rgba(100,150,220,0.7)" },
                    { label: "Signed Off",  value: String(diagArchiveSummary.signedOffCount),                    color: "rgba(74,222,128,0.65)" },
                    { label: "Exported",    value: String(diagArchiveSummary.exportedCount),                     color: "rgba(160,120,255,0.65)" },
                    { label: "In Progress", value: String(diagArchiveSummary.inProgressCount),                   color: "rgba(251,191,36,0.6)" },
                    { label: "Storage",     value: `${diagArchiveSummary.storageEstimateKb} KB`,                 color: "rgba(100,150,220,0.55)" },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex gap-1.5 items-center">
                      <span style={{ color: "rgba(70,90,140,0.5)" }}>{label}:</span>
                      <span style={{ color }}>{value}</span>
                    </div>
                  ))}
                </div>

                {diagArchiveSummary.newestConceptName && (
                  <div className="mb-0.5" style={{ color: "rgba(70,90,140,0.5)", fontSize: "9px" }}>
                    Newest: <span style={{ color: "rgba(100,150,220,0.65)" }}>{diagArchiveSummary.newestConceptName}</span>
                    {diagArchiveSummary.newestSavedAt && (
                      <span style={{ color: "rgba(60,80,130,0.4)" }}> — {diagArchiveSummary.newestSavedAt.slice(0, 10)}</span>
                    )}
                  </div>
                )}
                {diagArchiveSummary.oldestConceptName && diagArchiveSummary.oldestConceptName !== diagArchiveSummary.newestConceptName && (
                  <div className="mb-1" style={{ color: "rgba(70,90,140,0.5)", fontSize: "9px" }}>
                    Oldest: <span style={{ color: "rgba(100,150,220,0.55)" }}>{diagArchiveSummary.oldestConceptName}</span>
                    {diagArchiveSummary.oldestSavedAt && (
                      <span style={{ color: "rgba(60,80,130,0.4)" }}> — {diagArchiveSummary.oldestSavedAt.slice(0, 10)}</span>
                    )}
                  </div>
                )}

                {/* Mini record list — up to 5 */}
                {(() => {
                  if (diagArchiveSummary.recordCount === 0) {
                    return (
                      <div className="mb-1" style={{ color: "rgba(50,70,110,0.45)", fontStyle: "italic", fontSize: "9px" }}>
                        No archived concepts yet
                      </div>
                    );
                  }
                  const allRecs = loadMissionConceptArchive();
                  const preview = allRecs.slice(0, 5);
                  return (
                    <div className="mb-1.5 flex flex-col gap-0.5">
                      {preview.map(r => (
                        <div key={r.id} className="flex items-center gap-1.5 px-1.5 py-0.5 rounded"
                          style={{ background: "rgba(40,60,120,0.08)", border: "1px solid rgba(60,90,160,0.08)" }}>
                          <span className="flex-1 overflow-hidden" style={{ color: "rgba(100,150,220,0.65)", fontSize: "8px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {r.conceptName}
                          </span>
                          <span style={{ color: "rgba(100,150,180,0.5)", fontSize: "7px", flexShrink: 0 }}>
                            {r.readinessScore}%
                          </span>
                          <span style={{
                            fontSize: "7px", padding: "0 3px", borderRadius: "2px", flexShrink: 0,
                            color: r.planningStage === "SIGNED_OFF" ? "rgba(74,222,128,0.65)" : r.planningStage === "EXPORTED" ? "rgba(160,120,255,0.65)" : "rgba(251,191,36,0.6)",
                          }}>
                            {r.planningStage.replace("_", " ")}
                          </span>
                          <span style={{ color: "rgba(60,80,130,0.4)", fontSize: "7px", flexShrink: 0 }}>
                            {r.savedAt.slice(0, 10)}
                          </span>
                        </div>
                      ))}
                      {allRecs.length > 5 && (
                        <div style={{ color: "rgba(60,80,130,0.45)", fontSize: "8px", textAlign: "center" }}>
                          +{allRecs.length - 5} more
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Controls */}
                <div className="flex gap-1.5 mt-0.5">
                  <button
                    onClick={() => {
                      setArchiveRefreshKey(n => n + 1);
                      fireFeedEntry("Atlas", "Archive status refreshed");
                    }}
                    className="flex-1 px-2 py-1 rounded text-[8px] font-mono transition-all"
                    style={{
                      background: "rgba(60,100,220,0.08)",
                      border:     "1px solid rgba(80,130,255,0.2)",
                      color:      "rgba(100,150,255,0.65)",
                      cursor:     "pointer",
                    }}
                  >
                    Refresh Archive Status
                  </button>
                  {!diagPendingClear ? (
                    <button
                      onClick={() => setDiagPendingClear(true)}
                      className="flex-1 px-2 py-1 rounded text-[8px] font-mono transition-all"
                      style={{
                        background: "rgba(50,10,10,0.1)",
                        border:     "1px solid rgba(248,113,113,0.15)",
                        color:      "rgba(248,113,113,0.5)",
                        cursor:     "pointer",
                      }}
                    >
                      Clear Local Archive
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        clearMissionConceptArchive();
                        setDiagPendingClear(false);
                        setArchiveRefreshKey(n => n + 1);
                        fireFeedEntry("Human", "Local archive cleared");
                      }}
                      className="flex-1 px-2 py-1 rounded text-[8px] font-mono transition-all"
                      style={{
                        background: "rgba(80,20,10,0.2)",
                        border:     "1px solid rgba(248,113,113,0.35)",
                        color:      "rgba(248,113,113,0.85)",
                        cursor:     "pointer",
                      }}
                    >
                      Confirm Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Demo Mode strip ── */}
          <div className="w-full flex items-center justify-center gap-2.5 shrink-0">
            <button
              onClick={() => setDemoMode((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1 rounded text-[9px] font-mono transition-all"
              style={{
                background: demoMode ? "rgba(20,180,210,0.1)"  : "rgba(20,28,55,0.5)",
                border:     `1px solid ${demoMode ? "rgba(20,200,240,0.3)" : "rgba(55,70,120,0.25)"}`,
                color:      demoMode ? "#22d3ee" : "rgba(90,115,165,0.45)",
              }}
            >
              DEMO MODE
            </button>
            {demoMode && (
              <span className="text-[8px] font-mono" style={{ color: "rgba(20,200,240,0.45)" }}>
                Presentation safe — no tools, no external actions
              </span>
            )}
          </div>
        </div>

        {/* ═══ RIGHT COLUMN ═══ */}
        <div className="w-[252px] shrink-0 flex flex-col gap-2.5 p-3 overflow-y-auto"
          style={{ borderLeft: "1px solid rgba(50,65,110,0.4)" }}>

          {/* Command Center Dashboard — top of right column */}
          <CommandCenterDashboard
            missions={demoMode ? DEMO_MISSIONS : missions}
            activeDryRunBlueprint={activeDryRunBlueprint}
            pipelineMissions={pipelineMissions}
            archiveRecordCount={diagArchiveSummary.recordCount}
            demoMode={demoMode}
            onFeedEntry={fireFeedEntry}
          />

          {/* Readiness — collapsible, hidden by default to reduce noise */}
          <div className="flex items-center gap-2 px-1 pt-1">
            <TrendingUp className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <button
              onClick={() => setShowReadiness(v => !v)}
              className="flex-1 flex items-center gap-1.5 text-left"
              title="Track progress toward operational readiness"
            >
              <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
                style={{ color: "rgba(120,155,210,0.7)" }}>Readiness</span>
              <ChevronRight
                className="w-3 h-3 transition-transform duration-200"
                style={{ color: "rgba(80,100,150,0.4)", transform: showReadiness ? "rotate(90deg)" : "rotate(0deg)" }}
              />
            </button>
            {showReadiness && (
              <button
                onClick={resetReadiness}
                className="text-[9px] font-mono px-1 py-0.5 rounded transition-opacity hover:opacity-100 opacity-40"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
                title="Reset to defaults"
              >
                RST
              </button>
            )}
          </div>

          {showReadiness && (
            <>
              <div className="px-1 pb-0.5">
                <span className="text-[8px] font-mono" style={{ color: "rgba(70,90,130,0.45)" }}>
                  Local progress tracking — click % to edit. Does not affect execution.
                </span>
              </div>
              <div className="space-y-3 px-1 pb-1">
                {readiness.map((r, i) => (
                  <ReadinessBar
                    key={r.label}
                    {...r}
                    index={i}
                    onUpdate={(newPct) => updateReadiness(r.label, newPct)}
                  />
                ))}
              </div>
            </>
          )}

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          {/* Factory Flow Walkthrough — replaces the old 5-step Start Here section */}
          <FactoryFlowWalkthroughPanel
            missionCount={(demoMode ? DEMO_MISSIONS : missions).length}
          />

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          <div id="atlas-mission-queue" />
          {/* Mission Queue Summary — overview before full card list */}
          <MissionQueueSummaryPanel
            missions={demoMode ? DEMO_MISSIONS : missions}
            activeDryRunBlueprint={activeDryRunBlueprint}
            pipelineMissions={pipelineMissions}
            archiveRecordCount={diagArchiveSummary.recordCount}
          />
          {/* Mission Queue */}
          <div className="flex items-center gap-2 px-1">
            <Rocket className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
              title="Ideas and projects Atlas is planning — workers suggested, not yet active"
              style={{ color: "rgba(120,155,210,0.7)" }}>Mission Queue</span>
            <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: "rgba(100,160,255,0.08)", color: "rgba(140,185,255,0.55)", border: "1px solid rgba(80,120,200,0.18)" }}>
              {(demoMode ? DEMO_MISSIONS : missions).length}
            </span>
            {!demoMode && missions.length > 0 && (
              <button
                onClick={clearMissions}
                className="text-[9px] font-mono px-1 py-0.5 rounded transition-opacity hover:opacity-100 opacity-40"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
                title="Clear mission queue"
              >
                CLR
              </button>
            )}
          </div>

          {(pendingApprovalCount + readyAsgnCount) > 0 && !demoMode && (
            <div className="flex items-center gap-3 px-2 py-1 rounded text-[8px] font-mono"
              style={{ background: "rgba(14,18,40,0.5)", border: "1px solid rgba(50,65,110,0.25)" }}>
              {pendingApprovalCount > 0 && <span style={{ color: "#fbbf24" }}>⏳ {pendingApprovalCount} PENDING</span>}
              {readyAsgnCount > 0 && <span style={{ color: "#4ade80" }}>◆ {readyAsgnCount} READY</span>}
              {rejectedAsgnCount > 0 && <span style={{ color: "rgba(248,113,113,0.5)" }}>✗ {rejectedAsgnCount} REJECTED</span>}
            </div>
          )}

          {(demoMode ? DEMO_MISSIONS : missions).length > 0 ? (
            <div className="space-y-1.5">
              {(demoMode ? DEMO_MISSIONS : missions).map((m, i) => (
                <MissionCard
                  key={m.id} m={m} index={i}
                  assignments={assignments[m.id]}
                  onApprove={handleApproveAssignment}
                  onReject={handleRejectAssignment}
                  onApproveAll={handleApproveAll}
                  demoMode={demoMode}
                  inPipeline={pipelineIds.has(m.id)}
                  onSendToPipeline={handleSendToPipeline}
                />
              ))}
            </div>
          ) : (
            <div className="px-3 py-3 rounded text-center space-y-1"
              style={{ background: "rgba(14,18,40,0.5)", border: "1px dashed rgba(60,80,130,0.3)" }}>
              <div className="text-[9px] font-mono" style={{ color: "rgba(80,100,150,0.5)" }}>
                No missions yet
              </div>
              <div className="text-[8px] font-mono" style={{ color: "rgba(60,80,120,0.4)" }}>
                Type or speak a business idea below to start
              </div>
            </div>
          )}

          <div className="px-1">
            <span className="text-[8px] font-mono" style={{ color: "rgba(70,90,130,0.4)" }}>
              Planning only — workers suggested, not activated
            </span>
          </div>

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          <div id="atlas-intake" />
          {/* Business Idea Intake + Department Blueprint — hidden in demo mode */}
          {!demoMode && (
            <BusinessIdeaIntakePanel
              onFeedEntry={fireFeedEntry}
              onCreateMission={handleCommandSubmit}
              onRunDryRun={setActiveDryRunBlueprint}
              onRefine={() => setActiveDryRunBlueprint(null)}
              demoMode={demoMode}
            />
          )}
          {!demoMode && activeDryRunBlueprint && (
            <BlueprintDepartmentDryRunPanel
              blueprint={activeDryRunBlueprint}
              onFeedEntry={fireFeedEntry}
              onDismiss={() => setActiveDryRunBlueprint(null)}
            />
          )}

          <div id="atlas-pipeline" />
          {/* Local Pipeline Dashboard + Execution Gate + Dry-Run Preview — hidden in demo mode */}
          {!demoMode && (
            <>
              <PipelineDashboard
                missions={pipelineMissions}
                loading={pipelineLoading}
                error={pipelineError}
                onRefresh={handleRefreshPipeline}
              />
              <ExecutionGatePanel
                missionCount={pipelineMissions?.length ?? 0}
                onInspect={handleGateInspect}
                dryRunReviewed={latestReviewState === "REVIEWED"}
              />
              <WorkerDryRunPanel
                missions={pipelineMissions}
                onFeedEntry={fireFeedEntry}
                onReviewStateChange={setLatestReviewState}
                onPreviewWorkerChange={setLatestPreviewWorkerId}
                onSaveSuccess={() => setReviewHistoryRefresh(n => n + 1)}
                demoMode={demoMode}
              />
              <MultiWorkerDryRunPanel
                missions={pipelineMissions}
                localMissions={demoMode ? DEMO_MISSIONS : missions}
                assignments={assignments}
                onFeedEntry={fireFeedEntry}
                demoMode={demoMode}
              />
              <ReviewHistoryPanel
                demoMode={demoMode}
                refreshTrigger={reviewHistoryRefresh}
                onFeedEntry={fireFeedEntry}
              />
            </>
          )}

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          <div id="atlas-archive" />
          {/* Saved Concepts Archive */}
          <SavedConceptsPanel
            onFeedEntry={fireFeedEntry}
            refreshKey={archiveRefreshKey}
            onOpenReview={(r) => {
              setArchiveReviewRecord(r);
              fireFeedEntry("Human", `Archived concept opened in read-only review mode: "${r.conceptName}"`);
            }}
            onCloseReview={() => {
              setArchiveReviewRecord(null);
              fireFeedEntry("Human", "Archive review mode closed");
            }}
            reviewingId={archiveReviewRecord?.id ?? null}
          />

          {/* Archive Review Mode Panel */}
          {archiveReviewRecord && (
            <>
              <div className="h-px" style={{ background: "rgba(160,120,255,0.2)" }} />
              <ArchiveReviewModePanel
                record={archiveReviewRecord}
                onClose={() => {
                  setArchiveReviewRecord(null);
                  fireFeedEntry("Human", "Archive review mode closed");
                }}
                onFeedEntry={fireFeedEntry}
              />
            </>
          )}

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          {/* Atlas Notes */}
          <div className="flex items-center gap-2 px-1">
            <FileText className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
              style={{ color: "rgba(120,155,210,0.7)" }}>Atlas Notes</span>
            {!demoMode && (
              <span
                className="ml-auto text-[9px] font-mono transition-colors"
                style={{ color: notesSaveStatus === "editing" ? "#fbbf24" : "rgba(70,90,130,0.45)" }}
              >
                {notesSaveStatus === "editing" ? "Editing…" : "Saved"}
              </span>
            )}
            {!demoMode && notes.length > 0 && (
              <button
                onClick={clearNotes}
                className="text-[9px] font-mono px-1 py-0.5 rounded transition-opacity hover:opacity-100 opacity-40"
                style={{ color: "rgba(140,185,255,0.7)", border: "1px solid rgba(80,120,200,0.15)" }}
                title="Clear notes"
              >
                CLR
              </button>
            )}
          </div>

          {demoMode ? (
            <div className="w-full px-2 py-2 rounded text-[10px] font-mono"
              style={{
                color:      "rgba(80,110,160,0.35)",
                background: "rgba(10,14,38,0.5)",
                border:     "1px solid rgba(40,55,90,0.3)",
                fontFamily: "'JetBrains Mono', monospace",
                lineHeight: 1.65,
                minHeight:  "60px",
                fontStyle:  "italic",
              }}>
              — notes hidden in demo mode —
            </div>
          ) : (
            <textarea
              value={notes}
              onChange={(e) => handleNotesChange(e.target.value)}
              placeholder="Capture ideas, decisions, and tactical notes…"
              rows={3}
              className="w-full resize-none outline-none text-[10px] font-mono px-2 py-2 rounded placeholder:opacity-30"
              style={{
                color:       "rgba(180,205,255,0.85)",
                background:  "rgba(10,14,38,0.7)",
                border:      "1px solid rgba(50,65,110,0.4)",
                fontFamily:  "'JetBrains Mono', monospace",
                lineHeight:  1.65,
                caretColor:  "#60a5fa",
              }}
            />
          )}

          {!demoMode && (
            <div className="flex items-center justify-between px-1">
              <span className="text-[9px] font-mono" style={{ color: "rgba(70,90,130,0.4)" }}>
                Manual only — local until sent
              </span>
              {notes.length > 0 && (
                <span className="text-[9px] font-mono" style={{ color: "rgba(70,90,130,0.4)" }}>
                  {notes.length} chars
                </span>
              )}
            </div>
          )}

          {!demoMode && (
            <button
              onClick={sendNoteToAtlas}
              disabled={!notes.trim() || isStreaming}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-[10px] font-mono transition-all disabled:opacity-25"
              style={{
                background: "rgba(60,100,200,0.12)",
                border:     "1px solid rgba(80,130,255,0.3)",
                color:      "rgba(140,185,255,0.85)",
              }}
            >
              <Send className="w-3 h-3" />
              SEND NOTE
            </button>
          )}

          {/* Divider */}
          <div className="h-px" style={{ background: "rgba(50,65,110,0.4)" }} />

          {/* Live Activity Feed — command-triggered entries injected via commandEvent */}
          <div className="flex items-center gap-2 px-1">
            <Terminal className="w-3.5 h-3.5" style={{ color: "rgba(100,160,255,0.6)" }} />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase"
              style={{ color: "rgba(120,155,210,0.7)" }}>Live Activity</span>
            <span className="ml-auto text-[7px] font-mono" style={{ color: "rgba(60,80,130,0.4)" }}
              title="Timeline of local Atlas actions">local only</span>
          </div>

          <div className="flex-1 flex flex-col min-h-[200px] overflow-hidden">
            <ActivityFeed feedEntry={feedEntry} />
          </div>

          {/* Alert state */}
          <div className="px-3 py-2 rounded"
            style={{
              background: "rgba(40,60,20,0.4)",
              border: "1px solid rgba(74,222,128,0.25)",
            }}>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: "#4ade80" }} />
              <span className="text-[10px] font-mono" style={{ color: "rgba(140,200,160,0.8)" }}>
                No blocked actions. Local-only mode active.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
