// Atlas Runtime Sandbox Shell — architecture design only
// No execution. No runtime process. No tool calls. No integrations.

export type RuntimeDryRunStatus =
  | "IDLE"
  | "STREAMING"
  | "DONE"
  | "FAILED"
  | "CANCELLED";

export type RuntimeDryRunDecision =
  | "NOT_REVIEWED"
  | "APPROVED_AS_PREVIEW"
  | "NEEDS_REVISION"
  | "REJECTED";

export type RuntimeDryRunAuditDecision = RuntimeDryRunDecision;

export interface RuntimeDryRunAuditRecord {
  id:            string;
  createdAt:     string;
  updatedAt:     string;
  conceptName:   string;
  workerId:      string;
  workerName:    string;
  taskText:      string;
  outputPreview: string;
  provider:      string;
  model:         string;
  simulated:     boolean;
  decision:      RuntimeDryRunAuditDecision;
  decisionAt?:   string;
  safetyFlags: {
    executionPerformed:     false;
    toolsUsed:              false;
    externalActions:        false;
    workerRuntimeConnected: false;
    executionGateLocked:    true;
  };
}

export type RuntimeSandboxStatus =
  | "NOT_CONFIGURED"
  | "DESIGN_ONLY"
  | "LOCKED"
  | "READY_FOR_REVIEW"
  | "ACTIVE_BLOCKED";

export type RuntimeSandboxCapability =
  | "WORKER_QUEUE"
  | "TASK_RUNNER"
  | "TOOL_PROXY"
  | "LOG_CAPTURE"
  | "HUMAN_APPROVAL_GATE"
  | "ROLLBACK_PLAN"
  | "DRY_RUN_MODE"
  | "AUDIT_TRAIL";

export interface RuntimeSandboxComponent {
  id:            string;
  label:         string;
  purpose:       string;
  status:        RuntimeSandboxStatus;
  capabilities:  RuntimeSandboxCapability[];
  riskLevel:     "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  blockedReason: string;
}

export const RUNTIME_SANDBOX_COMPONENTS: RuntimeSandboxComponent[] = [
  {
    id:            "worker-queue",
    label:         "Worker Queue",
    purpose:       "Receives task dispatch requests and queues them for the Task Runner",
    status:        "NOT_CONFIGURED",
    capabilities:  ["WORKER_QUEUE"],
    riskLevel:     "HIGH",
    blockedReason: "No runtime configured. Worker dispatch disabled.",
  },
  {
    id:            "task-runner",
    label:         "Task Runner",
    purpose:       "Executes queued tasks against assigned worker agents",
    status:        "LOCKED",
    capabilities:  ["TASK_RUNNER"],
    riskLevel:     "CRITICAL",
    blockedReason: "Execution Gate locked. Worker runtime not connected.",
  },
  {
    id:            "tool-proxy",
    label:         "Tool Proxy",
    purpose:       "Mediates all tool calls — enforces allow-list, rate limits, and audit logging",
    status:        "NOT_CONFIGURED",
    capabilities:  ["TOOL_PROXY", "AUDIT_TRAIL"],
    riskLevel:     "HIGH",
    blockedReason: "No tools connected. Tool proxy not configured.",
  },
  {
    id:            "human-approval-gate",
    label:         "Human Approval Gate",
    purpose:       "Pauses execution at defined checkpoints for human review before proceeding",
    status:        "DESIGN_ONLY",
    capabilities:  ["HUMAN_APPROVAL_GATE"],
    riskLevel:     "MEDIUM",
    blockedReason: "Gate mechanism designed but no runtime to attach to.",
  },
  {
    id:            "audit-log",
    label:         "Audit Log",
    purpose:       "Records all worker actions, tool calls, decisions, and timestamps",
    status:        "NOT_CONFIGURED",
    capabilities:  ["AUDIT_TRAIL", "LOG_CAPTURE"],
    riskLevel:     "LOW",
    blockedReason: "No runtime to log. Log sink not configured.",
  },
  {
    id:            "dry-run-executor",
    label:         "Dry-Run Executor",
    purpose:       "Simulates task execution and reports predicted outcomes without real side-effects",
    status:        "DESIGN_ONLY",
    capabilities:  ["DRY_RUN_MODE", "TASK_RUNNER"],
    riskLevel:     "LOW",
    blockedReason: "Dry-run mode designed. Awaiting runtime wiring.",
  },
  {
    id:            "rollback-kill-switch",
    label:         "Rollback / Kill Switch",
    purpose:       "Immediately halts all active workers and reverts uncommitted actions",
    status:        "DESIGN_ONLY",
    capabilities:  ["ROLLBACK_PLAN"],
    riskLevel:     "MEDIUM",
    blockedReason: "No active workers. Kill switch is a no-op until runtime is live.",
  },
  {
    id:            "runtime-permissions",
    label:         "Runtime Permissions",
    purpose:       "Controls which capabilities each worker agent is allowed to invoke",
    status:        "NOT_CONFIGURED",
    capabilities:  ["HUMAN_APPROVAL_GATE", "TOOL_PROXY"],
    riskLevel:     "HIGH",
    blockedReason: "Permission schema not defined. No workers active.",
  },
  {
    id:            "output-review",
    label:         "Output Review",
    purpose:       "Stages worker output for human inspection before any downstream action",
    status:        "DESIGN_ONLY",
    capabilities:  ["HUMAN_APPROVAL_GATE", "AUDIT_TRAIL"],
    riskLevel:     "LOW",
    blockedReason: "No output to review. Workers not running.",
  },
  {
    id:            "error-containment",
    label:         "Error Containment",
    purpose:       "Catches worker failures, prevents error cascades, triggers human notification",
    status:        "DESIGN_ONLY",
    capabilities:  ["ROLLBACK_PLAN", "LOG_CAPTURE"],
    riskLevel:     "MEDIUM",
    blockedReason: "No active errors. Containment logic designed but dormant.",
  },
];

// ── Runtime Permissions Schema ────────────────────────────────────

export type RuntimePermissionCategory =
  | "READ_DATA"
  | "DRAFT_OUTPUT"
  | "WRITE_LOCAL_FILE"
  | "SEND_MESSAGE"
  | "MODIFY_CALENDAR"
  | "UPDATE_DATABASE"
  | "CALL_EXTERNAL_API"
  | "RUN_CODE"
  | "DEPLOY_CHANGE"
  | "PROCESS_PAYMENT"
  | "DELETE_OR_ARCHIVE"
  | "LEGAL_OR_FINANCIAL_COMMITMENT";

export type RuntimePermissionStatus =
  | "NOT_REQUESTED"
  | "REQUESTED"
  | "BLOCKED"
  | "APPROVAL_REQUIRED"
  | "APPROVED_FOR_FUTURE_REVIEW"
  | "DENIED";

export type RuntimePermissionRisk = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface RuntimePermissionRule {
  id:                     string;
  category:               RuntimePermissionCategory;
  label:                  string;
  description:            string;
  defaultStatus:          RuntimePermissionStatus;
  riskLevel:              RuntimePermissionRisk;
  requiresHumanApproval:  boolean;
  requiresToolConnection: boolean;
  requiresAuditLog:       boolean;
  irreversible:           boolean;
  currentAllowed:         false;
  blockedReason:          string;
}

export const RUNTIME_PERMISSION_RULES: RuntimePermissionRule[] = [
  {
    id:                     "read-local-project-data",
    category:               "READ_DATA",
    label:                  "Read Local Project Data",
    description:            "Worker reads files from the local project directory (source code, docs, configs)",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "LOW",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "No file-system tool connected. Execution Gate locked.",
  },
  {
    id:                     "read-planning-archive",
    category:               "READ_DATA",
    label:                  "Read Planning Archive",
    description:            "Worker reads from the Mission Concept Archive to inform task planning",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "LOW",
    requiresHumanApproval:  true,
    requiresToolConnection: false,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "executionEnabled: false. Workers cannot read archive at runtime.",
  },
  {
    id:                     "draft-email",
    category:               "DRAFT_OUTPUT",
    label:                  "Draft an Email",
    description:            "Worker composes an email draft without sending — requires human review before send",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "MEDIUM",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Gmail integration not connected. Execution Gate locked.",
  },
  {
    id:                     "send-email",
    category:               "SEND_MESSAGE",
    label:                  "Send an Email",
    description:            "Worker sends an email directly — high risk, irreversible once sent",
    defaultStatus:          "BLOCKED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "Gmail integration not connected. Send action is irreversible — explicit human approval required per message.",
  },
  {
    id:                     "draft-whatsapp-message",
    category:               "DRAFT_OUTPUT",
    label:                  "Draft WhatsApp Message",
    description:            "Worker drafts a WhatsApp message for human review before sending",
    defaultStatus:          "BLOCKED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "WhatsApp integration permanently blocked at integration guardrail layer.",
  },
  {
    id:                     "send-whatsapp-message",
    category:               "SEND_MESSAGE",
    label:                  "Send WhatsApp Message",
    description:            "Worker sends a WhatsApp message directly to a contact or group",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "WhatsApp permanently blocked. No exceptions. Cannot be unblocked without explicit safety review.",
  },
  {
    id:                     "read-google-calendar",
    category:               "READ_DATA",
    label:                  "Read Google Calendar",
    description:            "Worker reads calendar events for scheduling context",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "LOW",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Google Calendar integration not connected. Execution Gate locked.",
  },
  {
    id:                     "modify-google-calendar",
    category:               "MODIFY_CALENDAR",
    label:                  "Modify Google Calendar",
    description:            "Worker creates, updates, or deletes calendar events",
    defaultStatus:          "BLOCKED",
    riskLevel:              "MEDIUM",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Google Calendar integration not connected. Write actions require explicit per-event approval.",
  },
  {
    id:                     "read-google-drive",
    category:               "READ_DATA",
    label:                  "Read Google Drive",
    description:            "Worker reads documents and files from Google Drive",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "MEDIUM",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Google Drive integration not connected. Execution Gate locked.",
  },
  {
    id:                     "write-local-file",
    category:               "WRITE_LOCAL_FILE",
    label:                  "Write Local File",
    description:            "Worker creates or modifies a file in the local project directory",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "MEDIUM",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "No file-system tool connected. File write requires human approval per file.",
  },
  {
    id:                     "modify-repo-code",
    category:               "WRITE_LOCAL_FILE",
    label:                  "Modify Repository Code",
    description:            "Worker edits source code files in the project repository",
    defaultStatus:          "APPROVAL_REQUIRED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Execution Gate locked. Code modification requires human review of every diff.",
  },
  {
    id:                     "run-local-command",
    category:               "RUN_CODE",
    label:                  "Run Local Command",
    description:            "Worker executes a shell command on the local machine",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Local command execution is CRITICAL risk. Requires dedicated safety review before any form of enablement.",
  },
  {
    id:                     "push-to-github",
    category:               "DEPLOY_CHANGE",
    label:                  "Push to GitHub",
    description:            "Worker pushes code commits to a GitHub repository branch",
    defaultStatus:          "BLOCKED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "GitHub integration not connected. Push is irreversible once received by remote. Requires human sign-off per push.",
  },
  {
    id:                     "deploy-to-hosting",
    category:               "DEPLOY_CHANGE",
    label:                  "Deploy to Hosting",
    description:            "Worker triggers a deployment to a live hosting environment",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "No hosting integration connected. Deploy is CRITICAL — affects live production. Cannot be enabled without dedicated safety review.",
  },
  {
    id:                     "create-payment-link",
    category:               "PROCESS_PAYMENT",
    label:                  "Create Payment Link",
    description:            "Worker generates a Stripe payment link for a product or service",
    defaultStatus:          "BLOCKED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           false,
    currentAllowed:         false,
    blockedReason:          "Stripe permanently blocked at integration guardrail layer.",
  },
  {
    id:                     "charge-payment",
    category:               "PROCESS_PAYMENT",
    label:                  "Charge Payment",
    description:            "Worker initiates a payment charge against a customer's payment method",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "Stripe permanently blocked. Payment charges are irreversible and CRITICAL risk. No exceptions.",
  },
  {
    id:                     "delete-file-data",
    category:               "DELETE_OR_ARCHIVE",
    label:                  "Delete File / Data",
    description:            "Worker permanently deletes a file or data record",
    defaultStatus:          "BLOCKED",
    riskLevel:              "HIGH",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "Delete actions are irreversible. Requires explicit human approval per deletion. No tool connected.",
  },
  {
    id:                     "archive-delete-customer-record",
    category:               "DELETE_OR_ARCHIVE",
    label:                  "Archive / Delete Customer Record",
    description:            "Worker archives or deletes a CRM customer record",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: true,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "CRM integration not connected. Customer record deletion is CRITICAL — legal and compliance implications. Permanently blocked until dedicated safety review.",
  },
  {
    id:                     "legal-financial-commitment",
    category:               "LEGAL_OR_FINANCIAL_COMMITMENT",
    label:                  "Make Legal / Financial Commitment",
    description:            "Worker takes any action that creates a legal obligation or financial liability",
    defaultStatus:          "BLOCKED",
    riskLevel:              "CRITICAL",
    requiresHumanApproval:  true,
    requiresToolConnection: false,
    requiresAuditLog:       true,
    irreversible:           true,
    currentAllowed:         false,
    blockedReason:          "Legal and financial commitments are CRITICAL and irreversible. This permission class can never be enabled without dedicated legal review and explicit written human authorisation.",
  },
];

export interface RuntimePermissionSummary {
  totalRules:                number;
  allowedCount:              number;
  blockedCount:              number;
  approvalRequiredCount:     number;
  criticalCount:             number;
  irreversibleCount:         number;
  toolConnectionRequiredCount: number;
  auditRequiredCount:        number;
  currentAllowedAllFalse:    boolean;
}

export function getRuntimePermissionSummary(): RuntimePermissionSummary {
  const rules = RUNTIME_PERMISSION_RULES;
  return {
    totalRules:                  rules.length,
    allowedCount:                rules.filter(r => r.currentAllowed).length,
    blockedCount:                rules.filter(r => r.defaultStatus === "BLOCKED").length,
    approvalRequiredCount:       rules.filter(r => r.defaultStatus === "APPROVAL_REQUIRED").length,
    criticalCount:               rules.filter(r => r.riskLevel === "CRITICAL").length,
    irreversibleCount:           rules.filter(r => r.irreversible).length,
    toolConnectionRequiredCount: rules.filter(r => r.requiresToolConnection).length,
    auditRequiredCount:          rules.filter(r => r.requiresAuditLog).length,
    currentAllowedAllFalse:      rules.every(r => !r.currentAllowed),
  };
}

// ── Runtime Sandbox Readiness ─────────────────────────────────────

export interface RuntimeSandboxReadiness {
  architectureDefined:  number;
  workerQueue:          number;
  taskRunner:           number;
  toolProxy:            number;
  humanApprovalGate:    number;
  auditLog:             number;
  killSwitch:           number;
  dryRunPreview:        number;
  runtimePermissions:   number;
  overall:              number;
  status:               string;
}

export const RUNTIME_SANDBOX_READINESS: RuntimeSandboxReadiness = {
  architectureDefined:  20,
  workerQueue:          0,
  taskRunner:           0,
  toolProxy:            0,
  humanApprovalGate:    0,
  auditLog:             20,
  killSwitch:           0,
  dryRunPreview:        20,
  runtimePermissions:   20,
  overall:              25,
  status:               "NOT READY — DESIGN / SIMULATION ONLY",
};

export function runtimeStatusColor(status: RuntimeSandboxStatus): string {
  switch (status) {
    case "LOCKED":           return "rgba(248,113,113,0.65)";
    case "NOT_CONFIGURED":   return "rgba(251,191,36,0.55)";
    case "DESIGN_ONLY":      return "rgba(100,160,255,0.55)";
    case "READY_FOR_REVIEW": return "rgba(74,222,128,0.55)";
    case "ACTIVE_BLOCKED":   return "rgba(248,113,113,0.8)";
  }
}

export function riskLevelColor(risk: RuntimeSandboxComponent["riskLevel"]): string {
  switch (risk) {
    case "LOW":      return "rgba(74,222,128,0.55)";
    case "MEDIUM":   return "rgba(251,191,36,0.55)";
    case "HIGH":     return "rgba(251,146,60,0.65)";
    case "CRITICAL": return "rgba(248,113,113,0.75)";
  }
}
