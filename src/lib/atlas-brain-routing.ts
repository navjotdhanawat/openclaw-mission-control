// Atlas Brain Routing — AI cost-tier architecture.
// Assigns each worker a preferred brain tier so cheap/local models handle
// grunt work and advanced reasoning is reserved for high-value tasks.
// No execution enabled — planning + routing architecture only.

export type BrainTier =
  | "LOCAL_FREE"           // Ollama/local — formatting, classification, routing, simple drafts
  | "LOW_COST"             // Small cloud models — standard worker drafts, repetitive analysis
  | "ADVANCED_REASONING"   // Large cloud models — strategy, synthesis, architecture, risk
  | "PREMIUM_CRITICAL"     // Top-tier only — final exec synthesis, major irreversible decisions
  | "HUMAN_ONLY";          // No AI — spending money, legal commitments, real deploys, deletes

export interface BrainTierMeta {
  label:       string;
  abbrev:      string;
  description: string;
  color:       string;
  bg:          string;
  border:      string;
  costSignal:  string;
}

export const BRAIN_TIER_META: Record<BrainTier, BrainTierMeta> = {
  LOCAL_FREE: {
    label:      "Local / Free",
    abbrev:     "LOC",
    description:"Ollama or local inference — zero cloud cost. Suitable for formatting, classification, routing, extraction, and simple drafts.",
    color:      "rgba(74,222,128,0.85)",
    bg:         "rgba(74,222,128,0.07)",
    border:     "rgba(74,222,128,0.2)",
    costSignal: "Free",
  },
  LOW_COST: {
    label:      "Low Cost",
    abbrev:     "LOW",
    description:"Small/fast cloud models. Handles standard worker outputs, basic analysis, and repetitive structured tasks.",
    color:      "rgba(96,165,250,0.85)",
    bg:         "rgba(96,165,250,0.07)",
    border:     "rgba(96,165,250,0.2)",
    costSignal: "~$0.001/task",
  },
  ADVANCED_REASONING: {
    label:      "Advanced Reasoning",
    abbrev:     "ADV",
    description:"Large cloud models (e.g., Claude Sonnet, GPT-4o). Required for strategy, architecture, synthesis, and complex risk analysis.",
    color:      "rgba(167,139,250,0.85)",
    bg:         "rgba(167,139,250,0.07)",
    border:     "rgba(167,139,250,0.2)",
    costSignal: "~$0.01/task",
  },
  PREMIUM_CRITICAL: {
    label:      "Premium / Critical",
    abbrev:     "PRE",
    description:"Top-tier models (e.g., Claude Opus, o3). Reserved for final executive synthesis, high-stakes decisions, and complex multi-domain reasoning.",
    color:      "rgba(251,191,36,0.85)",
    bg:         "rgba(251,191,36,0.07)",
    border:     "rgba(251,191,36,0.2)",
    costSignal: "~$0.05–0.20/task",
  },
  HUMAN_ONLY: {
    label:      "Human Only",
    abbrev:     "HUM",
    description:"No AI brain permitted. Requires explicit human decision before proceeding. Covers legal commitments, spend approvals, production deploys, and deletes.",
    color:      "rgba(248,113,113,0.85)",
    bg:         "rgba(248,113,113,0.07)",
    border:     "rgba(248,113,113,0.25)",
    costSignal: "Human gate",
  },
};

export interface WorkerBrainPolicy {
  workerId:            string;
  preferredTier:       BrainTier;
  fallbackTier:        BrainTier;
  allowedTiers:        BrainTier[];
  brainUsePolicy:      string;
  localEligibleTasks:  string[];
  advancedRequiredFor: string[];
  humanOnlyFor:        string[];
}

export const WORKER_BRAIN_POLICIES: WorkerBrainPolicy[] = [
  {
    workerId:            "atlas",
    preferredTier:       "ADVANCED_REASONING",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "PREMIUM_CRITICAL"],
    brainUsePolicy:      "Use ADVANCED for routing, orchestration, and synthesis. Upgrade to PREMIUM only for final executive synthesis of a complete multi-department blueprint.",
    localEligibleTasks:  ["UI help responses", "Simple status formatting", "Thought-stream generation"],
    advancedRequiredFor: ["Mission decomposition", "Department routing decisions", "Multi-agent coordination", "Safety gate assessment"],
    humanOnlyFor:        ["Any real-world action dispatch", "Agent execution unlock requests"],
  },
  {
    workerId:            "chief-strategy-officer",
    preferredTier:       "ADVANCED_REASONING",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "PREMIUM_CRITICAL"],
    brainUsePolicy:      "Use ADVANCED for strategic analysis and OKR design. LOW_COST for structured formatting of known plans. Escalate to PREMIUM for high-stakes pivots.",
    localEligibleTasks:  ["Template filling", "KPI formatting", "Status summaries"],
    advancedRequiredFor: ["Strategic framing", "Mission planning", "Risk assessment", "Cross-department prioritisation"],
    humanOnlyFor:        ["Committing to external strategic agreements", "Budget allocation decisions"],
  },
  {
    workerId:            "product-manager",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for backlog drafts, user stories, and feature specs. Upgrade to ADVANCED for complex product architecture or market-fit analysis.",
    localEligibleTasks:  ["User story templates", "Acceptance criteria formatting", "Sprint notes"],
    advancedRequiredFor: ["Product architecture decisions", "Market-fit validation", "Feature prioritisation frameworks"],
    humanOnlyFor:        ["Committing to external product roadmaps", "Public release announcements"],
  },
  {
    workerId:            "research-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for standard literature summaries and data gathering. ADVANCED for novel insight synthesis or competitive intelligence analysis.",
    localEligibleTasks:  ["Source summarisation", "Data extraction", "Citation formatting"],
    advancedRequiredFor: ["Cross-domain insight synthesis", "Competitive intelligence framing", "Novel hypothesis generation"],
    humanOnlyFor:        ["Accessing private or paid research databases"],
  },
  {
    workerId:            "financial-agent",
    preferredTier:       "ADVANCED_REASONING",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "HUMAN_ONLY"],
    brainUsePolicy:      "ADVANCED for financial modelling, risk analysis, and forecast reasoning. LOW_COST for simple budget formatting. HUMAN_ONLY for any real spend or payment.",
    localEligibleTasks:  ["Budget table formatting", "Simple metric calculations"],
    advancedRequiredFor: ["Financial modelling", "Risk scenario analysis", "Unit economics breakdown"],
    humanOnlyFor:        ["Approving real expenditure", "Connecting to payment systems", "Signing financial commitments"],
  },
  {
    workerId:            "legal-agent",
    preferredTier:       "ADVANCED_REASONING",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "HUMAN_ONLY"],
    brainUsePolicy:      "ADVANCED for risk spotting, clause analysis, and compliance review. LOW_COST for formatting only. HUMAN_ONLY for any legal commitment or signing.",
    localEligibleTasks:  ["Document formatting", "Clause labelling"],
    advancedRequiredFor: ["Risk identification", "Compliance analysis", "Contract clause review"],
    humanOnlyFor:        ["Legal commitments", "Signing or agreeing to binding terms", "Data privacy decisions"],
  },
  {
    workerId:            "architect-agent",
    preferredTier:       "ADVANCED_REASONING",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "PREMIUM_CRITICAL"],
    brainUsePolicy:      "ADVANCED for system design, infrastructure architecture, and scalability analysis. LOW_COST for diagramming notes and template docs.",
    localEligibleTasks:  ["Boilerplate diagram notes", "Naming conventions", "Standard pattern descriptions"],
    advancedRequiredFor: ["System architecture design", "Scalability planning", "Technology stack selection", "Security architecture review"],
    humanOnlyFor:        ["Production infrastructure changes", "Cloud spend commitments"],
  },
  {
    workerId:            "developer-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "LOCAL_FREE",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOCAL_FREE/LOW_COST for boilerplate, scaffolding, tests, and routine code. ADVANCED for complex algorithm design or architectural refactoring.",
    localEligibleTasks:  ["Boilerplate generation", "Test scaffolding", "Code formatting", "CRUD operations"],
    advancedRequiredFor: ["Complex algorithm design", "Architectural refactoring", "Security-sensitive code review"],
    humanOnlyFor:        ["Production deploys", "Breaking schema changes", "Deleting production data"],
  },
  {
    workerId:            "qa-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "LOCAL_FREE",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOCAL_FREE for standard test checklists and regression templates. ADVANCED for complex failure analysis or accessibility audits.",
    localEligibleTasks:  ["Test case generation", "Checklist formatting", "Regression test templates"],
    advancedRequiredFor: ["Root cause analysis", "Accessibility audit", "Cross-browser edge case reasoning"],
    humanOnlyFor:        ["Approving a release to production"],
  },
  {
    workerId:            "devops-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOW_COST", "ADVANCED_REASONING", "HUMAN_ONLY"],
    brainUsePolicy:      "LOW_COST for CI/CD config drafts and monitoring setup. ADVANCED for complex infra design. HUMAN_ONLY for production changes.",
    localEligibleTasks:  ["Config file drafts", "Monitoring alert templates", "Deployment checklist formatting"],
    advancedRequiredFor: ["Infrastructure design", "Failure recovery planning", "Security hardening analysis"],
    humanOnlyFor:        ["Production deployments", "Infrastructure changes", "Secret/credential management"],
  },
  {
    workerId:            "marketing-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for standard campaign drafts and copy. ADVANCED for campaign strategy, positioning, and audience analysis.",
    localEligibleTasks:  ["Ad copy templates", "Email subject line drafts", "Social post formatting"],
    advancedRequiredFor: ["Campaign strategy", "Brand positioning", "Audience segmentation analysis"],
    humanOnlyFor:        ["Publishing live campaigns", "Ad spend commitments", "Sending emails to real audiences"],
  },
  {
    workerId:            "sales-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for outreach templates and pipeline drafts. ADVANCED for pricing strategy and competitive positioning analysis.",
    localEligibleTasks:  ["Outreach email templates", "CRM note formatting", "Lead qualification checklists"],
    advancedRequiredFor: ["Pricing strategy", "Competitive positioning", "Deal structuring analysis"],
    humanOnlyFor:        ["Sending real sales communications", "Accepting deals", "Connecting to CRM systems"],
  },
  {
    workerId:            "content-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "LOCAL_FREE",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for article drafts, social content, and blog posts. LOCAL_FREE for formatting and reformatting. ADVANCED for content strategy.",
    localEligibleTasks:  ["Article formatting", "Headline generation", "Meta description drafts", "Repurposing content to different formats"],
    advancedRequiredFor: ["Content strategy", "SEO architecture", "Editorial calendar design"],
    humanOnlyFor:        ["Publishing to live websites or platforms"],
  },
  {
    workerId:            "design-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "LOCAL_FREE",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for design briefs, component specs, and UI notes. LOCAL_FREE for formatting. ADVANCED for design system architecture.",
    localEligibleTasks:  ["Component spec formatting", "Design brief templates", "Colour palette notes"],
    advancedRequiredFor: ["Design system architecture", "User experience strategy", "Brand identity decisions"],
    humanOnlyFor:        ["Publishing design assets to production"],
  },
  {
    workerId:            "operations-agent",
    preferredTier:       "LOW_COST",
    fallbackTier:        "LOCAL_FREE",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for process docs, SOPs, and workflow automation plans. LOCAL_FREE for formatting. ADVANCED for complex process redesign.",
    localEligibleTasks:  ["SOP formatting", "Checklist generation", "Meeting summary drafts"],
    advancedRequiredFor: ["Process redesign", "Workflow automation strategy", "Cross-department coordination planning"],
    humanOnlyFor:        ["Connecting to real scheduling or automation systems"],
  },
  {
    workerId:            "customer-support-agent",
    preferredTier:       "LOCAL_FREE",
    fallbackTier:        "LOW_COST",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOCAL_FREE for FAQ drafts and response templates. LOW_COST for nuanced support scenarios. ADVANCED only for escalation strategy.",
    localEligibleTasks:  ["FAQ generation", "Response templates", "Ticket triage classification", "Knowledge base article drafts"],
    advancedRequiredFor: ["Escalation strategy design", "Complex complaint analysis", "Support process audit"],
    humanOnlyFor:        ["Sending real customer communications", "Refund processing", "Account access changes"],
  },
  {
    workerId:            "data-analyst",
    preferredTier:       "LOW_COST",
    fallbackTier:        "ADVANCED_REASONING",
    allowedTiers:        ["LOCAL_FREE", "LOW_COST", "ADVANCED_REASONING"],
    brainUsePolicy:      "LOW_COST for standard metrics and dashboard drafts. LOCAL_FREE for data formatting. ADVANCED for complex cross-dataset analysis and insight generation.",
    localEligibleTasks:  ["Metric table formatting", "Chart description drafts", "Report template generation"],
    advancedRequiredFor: ["Cross-dataset analysis", "Insight narrative generation", "Predictive model design"],
    humanOnlyFor:        ["Accessing production databases", "Exporting sensitive user data"],
  },
];

export function getWorkerBrainPolicy(workerId: string): WorkerBrainPolicy | undefined {
  return WORKER_BRAIN_POLICIES.find(p => p.workerId === workerId);
}

export function brainTierMeta(tier: BrainTier): BrainTierMeta {
  return BRAIN_TIER_META[tier];
}

export function allBrainPoliciesAssigned(workerIds: string[]): { assigned: number; total: number } {
  const total    = workerIds.length;
  const assigned = workerIds.filter(id => WORKER_BRAIN_POLICIES.some(p => p.workerId === id)).length;
  return { assigned, total };
}
