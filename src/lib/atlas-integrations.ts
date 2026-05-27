// Atlas Integration Guardrail Matrix — architecture model for external system connections.
// All integrations are currently NOT_CONNECTED or BLOCKED.
// No real OAuth, no real credentials, no active connections.
// This file defines the data model and safety guardrail levels only.

export type IntegrationState =
  | "NOT_CONNECTED"    // No access — default for all external systems
  | "READ_ONLY"        // Can read summaries only — no writes
  | "DRAFT_ONLY"       // Can draft content — no sends, no saves to external system
  | "APPROVAL_REQUIRED"// Actions require explicit human confirmation each time
  | "ACTION_ENABLED"   // Limited automation within defined rules
  | "BLOCKED";         // Explicitly disabled — will not connect under any circumstance

export type GuardrailLevel = 0 | 1 | 2 | 3 | 4 | 5;

// Level 0 — No access
// Level 1 — Read-only summaries (no raw data)
// Level 2 — Draft-only outputs (never sent or saved externally)
// Level 3 — Human approval required before every action
// Level 4 — Limited automation with defined rules and audit log
// Level 5 — Full autonomous control — NOT PERMITTED for any integration currently

export interface AtlasIntegration {
  id:                  string;
  name:                string;
  category:            "communication" | "productivity" | "finance" | "code" | "storage" | "memory" | "local";
  description:         string;
  currentState:        IntegrationState;
  maxPermittedLevel:   GuardrailLevel;  // hard ceiling — cannot exceed this
  currentLevel:        GuardrailLevel;  // always 0 currently
  plannedLevel:        GuardrailLevel;  // target when integration ships
  requires:            string[];        // prerequisites before activating
  workerAssignments:   string[];        // which worker IDs would use this integration
  riskNotes:           string;
  icon:                string;          // lucide icon name (informational only)
}

export const ATLAS_INTEGRATIONS: AtlasIntegration[] = [
  {
    id:                "gmail",
    name:              "Gmail",
    category:          "communication",
    description:       "Read email threads, draft replies, create labels, and send emails on behalf of the user.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["OAuth 2.0 Google consent", "User approval per send action", "Execution gate unlock for send tier"],
    workerAssignments: ["marketing-agent", "sales-agent", "customer-support-agent", "operations-agent"],
    riskNotes:         "Sending emails is irreversible. Must require explicit human approval per message. Drafts only until Level 3 gate approved.",
    icon:              "mail",
  },
  {
    id:                "google-calendar",
    name:              "Google Calendar",
    category:          "productivity",
    description:       "Read calendar events, suggest meeting times, draft event invites, and create events with approval.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["OAuth 2.0 Google consent", "User approval per create/edit action"],
    workerAssignments: ["operations-agent", "chief-strategy-officer"],
    riskNotes:         "Event creation can affect external parties. Read-only safe; create/modify requires approval gate.",
    icon:              "calendar",
  },
  {
    id:                "google-drive",
    name:              "Google Drive",
    category:          "storage",
    description:       "Read file metadata and content, draft documents, and save files to Drive with approval.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["OAuth 2.0 Google consent", "Folder-level permission scoping", "User approval per write"],
    workerAssignments: ["content-agent", "design-agent", "data-analyst", "operations-agent"],
    riskNotes:         "Shared Drive files visible to others. Writes must be approval-gated.",
    icon:              "folder",
  },
  {
    id:                "google-docs-sheets",
    name:              "Google Docs / Sheets",
    category:          "productivity",
    description:       "Read document content, draft structured documents and spreadsheets, append with approval.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["OAuth 2.0 Google consent", "Document-level scoping", "User approval per edit"],
    workerAssignments: ["data-analyst", "financial-agent", "content-agent", "operations-agent"],
    riskNotes:         "Spreadsheet edits can affect financial models. Read-only safe; edits require approval.",
    icon:              "file-text",
  },
  {
    id:                "whatsapp",
    name:              "WhatsApp",
    category:          "communication",
    description:       "Draft messages, read thread summaries, and send messages with explicit per-message approval.",
    currentState:      "BLOCKED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["WhatsApp Business API access", "Verified phone number", "User approval per message", "Execution gate unlock"],
    workerAssignments: ["customer-support-agent", "sales-agent", "marketing-agent"],
    riskNotes:         "Direct messaging is irreversible and high-risk for trust/spam. Blocked until a safe approval-gated flow is fully designed.",
    icon:              "message-circle",
  },
  {
    id:                "local-computer",
    name:              "Local Computer / File System",
    category:          "local",
    description:       "Read local files, write to approved directories (e.g., memory vault), run local processes in sandbox.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 2,
    currentLevel:      0,
    plannedLevel:      2,
    requires:          ["Explicit user path approval per directory", "Sandbox isolation", "No system-level access"],
    workerAssignments: ["developer-agent", "devops-agent", "data-analyst"],
    riskNotes:         "File system access is powerful. Must be strictly sandboxed. Max Level 2 (draft/write to vault only) until further safety review.",
    icon:              "hard-drive",
  },
  {
    id:                "browser-web",
    name:              "Browser / Web",
    category:          "productivity",
    description:       "Search the web, read public pages, and extract structured data for research tasks.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 2,
    currentLevel:      0,
    plannedLevel:      2,
    requires:          ["Search API key or local browser tool", "Read-only mode enforcement", "No form submission"],
    workerAssignments: ["research-agent", "marketing-agent", "data-analyst"],
    riskNotes:         "Web browsing is read-only safe. Form submission or login must be blocked.",
    icon:              "globe",
  },
  {
    id:                "github",
    name:              "GitHub / Code Repos",
    category:          "code",
    description:       "Read repository content, draft PRs, create branches, and push with human approval.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["GitHub OAuth or PAT", "Repository-level scoping", "User approval per push/PR"],
    workerAssignments: ["developer-agent", "architect-agent", "devops-agent", "qa-agent"],
    riskNotes:         "Code pushes can break production. Must require human review of every diff before merge.",
    icon:              "git-branch",
  },
  {
    id:                "stripe-payments",
    name:              "Stripe / Payments",
    category:          "finance",
    description:       "Read transaction summaries and draft payment-related content. No real transaction execution.",
    currentState:      "BLOCKED",
    maxPermittedLevel: 1,
    currentLevel:      0,
    plannedLevel:      1,
    requires:          ["Stripe API key — read scope only", "HUMAN_ONLY gate for any charge or refund"],
    workerAssignments: ["financial-agent"],
    riskNotes:         "Payments are irreversible and financially sensitive. Max Level 1 (read summaries only). All real charges are HUMAN_ONLY.",
    icon:              "credit-card",
  },
  {
    id:                "crm-sales-tools",
    name:              "CRM / Sales Tools",
    category:          "productivity",
    description:       "Read contact and pipeline data, draft outreach sequences, and log notes with approval.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 3,
    currentLevel:      0,
    plannedLevel:      3,
    requires:          ["CRM API key", "Contact-level permission scoping", "User approval per outreach send"],
    workerAssignments: ["sales-agent", "marketing-agent"],
    riskNotes:         "Contacting real people is irreversible from a relationship perspective. Drafts only until approval gate active.",
    icon:              "users",
  },
  {
    id:                "memory-vault",
    name:              "Obsidian Memory Vault",
    category:          "memory",
    description:       "Local Markdown vault for Atlas long-term memory — decisions, projects, people, reports. Write-after-approval only.",
    currentState:      "NOT_CONNECTED",
    maxPermittedLevel: 2,
    currentLevel:      0,
    plannedLevel:      2,
    requires:          ["Local vault directory configured", "User approval per write", "No silent memory writes"],
    workerAssignments: ["atlas", "chief-strategy-officer", "research-agent", "data-analyst"],
    riskNotes:         "Memory writes create persistent records. Must be explicit and approved. No automatic background writes.",
    icon:              "brain",
  },
];

export function integrationStateColor(state: IntegrationState): string {
  switch (state) {
    case "NOT_CONNECTED":     return "rgba(100,110,150,0.7)";
    case "READ_ONLY":         return "rgba(96,165,250,0.8)";
    case "DRAFT_ONLY":        return "rgba(34,211,238,0.8)";
    case "APPROVAL_REQUIRED": return "rgba(251,191,36,0.85)";
    case "ACTION_ENABLED":    return "rgba(74,222,128,0.85)";
    case "BLOCKED":           return "rgba(248,113,113,0.75)";
  }
}

export function integrationStateBg(state: IntegrationState): string {
  switch (state) {
    case "NOT_CONNECTED":     return "rgba(60,70,110,0.12)";
    case "READ_ONLY":         return "rgba(96,165,250,0.07)";
    case "DRAFT_ONLY":        return "rgba(34,211,238,0.07)";
    case "APPROVAL_REQUIRED": return "rgba(251,191,36,0.07)";
    case "ACTION_ENABLED":    return "rgba(74,222,128,0.07)";
    case "BLOCKED":           return "rgba(248,113,113,0.07)";
  }
}

export function activeIntegrationCount(): number {
  return ATLAS_INTEGRATIONS.filter(i =>
    i.currentState === "READ_ONLY" ||
    i.currentState === "DRAFT_ONLY" ||
    i.currentState === "APPROVAL_REQUIRED" ||
    i.currentState === "ACTION_ENABLED"
  ).length;
}
