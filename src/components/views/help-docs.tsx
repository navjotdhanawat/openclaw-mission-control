"use client";

import { useState } from "react";
import {
  BookOpen,
  HelpCircle,
  Wifi,
  Bot,
  Clock,
  Brain,
  Wrench,
  GitBranch,
  Shield,
  DollarSign,
  LayoutDashboard,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Terminal,
  MessageSquare,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";

interface Section {
  id: string;
  title: string;
  icon: React.ElementType;
  content: React.ReactNode;
}

export function HelpDocs() {
  const [expandedSection, setExpandedSection] = useState<string | null>("architecture");

  const sections: Section[] = [
    {
      id: "architecture",
      title: "Architecture Overview",
      icon: LayoutDashboard,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Mission Control is a centralized dashboard for managing multiple OpenClaw Gateway
            instances. It provides real-time visibility and control over your AI agent infrastructure.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Key Components:</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-start gap-2">
                <Terminal className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <div>
                  <strong className="text-foreground">Multi-Gateway Manager:</strong> Connects to
                  multiple OpenClaw gateways simultaneously, aggregating data and routing commands.
                </div>
              </li>
              <li className="flex items-start gap-2">
                <Wifi className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <div>
                  <strong className="text-foreground">WebSocket Protocol:</strong> Real-time
                  communication with gateways using the OpenClaw Gateway WebSocket API.
                </div>
              </li>
              <li className="flex items-start gap-2">
                <Bot className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <div>
                  <strong className="text-foreground">Agent Management:</strong> Create, configure,
                  and monitor AI agents across all connected gateways.
                </div>
              </li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Each gateway runs independently but reports to Mission Control, allowing you to manage
            distributed AI infrastructure from a single interface.
          </p>
        </div>
      ),
    },
    {
      id: "dashboard",
      title: "Dashboard & Kanban Board",
      icon: LayoutDashboard,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The main dashboard provides a Kanban-style task board for tracking work across your
            AI agents.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Task Columns:</h4>
            <ul className="space-y-2 text-sm">
              <li><Badge variant="outline" className="mr-2">INBOX</Badge> New tasks waiting to be assigned</li>
              <li><Badge variant="outline" className="mr-2">ASSIGNED</Badge> Tasks assigned to specific agents</li>
              <li><Badge variant="outline" className="mr-2">IN PROGRESS</Badge> Active work in progress</li>
              <li><Badge variant="outline" className="mr-2">REVIEW</Badge> Completed work awaiting review</li>
              <li><Badge variant="outline" className="mr-2">DONE</Badge> Finished tasks</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Drag and drop tasks between columns. Click any task to view details, comments, and history.
            The live terminal on the right shows real-time activity across all your agents.
          </p>
        </div>
      ),
    },
    {
      id: "chat",
      title: "Chat Interface",
      icon: MessageSquare,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The Chat interface lets you interact directly with any agent across your gateways in real-time.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Features:</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>• Select any agent from any connected gateway</li>
              <li>• Send messages and receive streaming responses</li>
              <li>• View conversation history</li>
              <li>• Monitor token usage and costs per session</li>
              <li>• Abort long-running operations</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Use this for quick interactions, testing agents, or troubleshooting issues.
          </p>
        </div>
      ),
    },
    {
      id: "agents",
      title: "Agent Management",
      icon: Bot,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Create and manage AI agents across all connected gateways. Each agent has its own
            workspace, identity, and configuration.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Creating an Agent:</h4>
            <ol className="space-y-2 text-sm text-muted-foreground list-decimal list-inside">
              <li>Choose a unique agent ID (e.g., "helper", "analyzer")</li>
              <li>Select which gateway to create it on</li>
              <li>Optionally provide an identity/SOUL.md file</li>
              <li>Configure the default model to use</li>
            </ol>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20 mt-4">
            <h4 className="font-bold text-sm mb-3">Agent Workspace:</h4>
            <p className="text-sm text-muted-foreground">
              Each agent gets a workspace directory containing:
            </p>
            <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
              <li>• <code className="text-xs bg-muted px-1 rounded">SOUL.md</code> - Agent identity and behavior</li>
              <li>• <code className="text-xs bg-muted px-1 rounded">MEMORY.md</code> - Long-term memory</li>
              <li>• <code className="text-xs bg-muted px-1 rounded">memory/</code> - Daily memory logs</li>
              <li>• <code className="text-xs bg-muted px-1 rounded">AGENTS.md</code> - Operating procedures</li>
            </ul>
          </div>
        </div>
      ),
    },
    {
      id: "memory",
      title: "Memory Management",
      icon: Brain,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            View and edit agent memory files across all gateways. Memory is how agents maintain
            context and learn over time.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Memory File Types:</h4>
            <ul className="space-y-3 text-sm">
              <li>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded mr-2">MEMORY.md</code>
                <span className="text-muted-foreground">
                  Long-term curated memory (main session only)
                </span>
              </li>
              <li>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded mr-2">memory/YYYY-MM-DD.md</code>
                <span className="text-muted-foreground">
                  Daily activity logs (raw notes)
                </span>
              </li>
              <li>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded mr-2">SOUL.md</code>
                <span className="text-muted-foreground">
                  Agent identity and core behavior
                </span>
              </li>
              <li>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded mr-2">AGENTS.md</code>
                <span className="text-muted-foreground">
                  Operating procedures and guidelines
                </span>
              </li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            The inline editor lets you view and modify files directly. Changes are saved back to
            the agent's workspace immediately.
          </p>
        </div>
      ),
    },
    {
      id: "skills",
      title: "Skills Management",
      icon: Wrench,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            View installed skills across all gateways. Skills extend agent capabilities with
            specialized tools and integrations.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Skill Information:</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>• <strong className="text-foreground">Name:</strong> Skill identifier</li>
              <li>• <strong className="text-foreground">Status:</strong> Enabled or disabled</li>
              <li>• <strong className="text-foreground">Version:</strong> Installed version</li>
              <li>• <strong className="text-foreground">Path:</strong> Location on filesystem</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Skills are managed per-gateway. The same skill can be installed on multiple gateways
            with different versions or configurations.
          </p>
        </div>
      ),
    },
    {
      id: "workflows",
      title: "Antfarm Workflows",
      icon: GitBranch,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Antfarm workflows are multi-agent automation systems that coordinate specialized agents
            to complete complex tasks.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Available Workflows:</h4>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2">
                <Badge variant="outline" className="bg-red-500/10 text-red-500 border-red-500/20 shrink-0 mt-0.5">
                  Bug Fix
                </Badge>
                <span className="text-muted-foreground">
                  Triages bugs, investigates root causes, and generates fixes
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Badge variant="outline" className="bg-blue-500/10 text-blue-500 border-blue-500/20 shrink-0 mt-0.5">
                  Feature Dev
                </Badge>
                <span className="text-muted-foreground">
                  Plans features, writes code, and tests implementations
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Badge variant="outline" className="bg-purple-500/10 text-purple-500 border-purple-500/20 shrink-0 mt-0.5">
                  Security
                </Badge>
                <span className="text-muted-foreground">
                  Audits code for vulnerabilities and suggests remediations
                </span>
              </li>
            </ul>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20 mt-4">
            <h4 className="font-bold text-sm mb-3">Starting a Workflow:</h4>
            <ol className="space-y-2 text-sm text-muted-foreground list-decimal list-inside">
              <li>Click "Start Workflow" for the desired workflow type</li>
              <li>Select which gateway to run on</li>
              <li>Describe the task in detail</li>
              <li>The triager agent will coordinate the work</li>
            </ol>
          </div>
        </div>
      ),
    },
    {
      id: "cron",
      title: "Scheduled Tasks",
      icon: Clock,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Schedule recurring tasks for any agent using cron expressions or simple intervals.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Schedule Examples:</h4>
            <ul className="space-y-2 text-sm font-mono">
              <li><code className="bg-muted px-2 py-1 rounded">0 9 * * *</code> - Daily at 9:00 AM</li>
              <li><code className="bg-muted px-2 py-1 rounded">*/15 * * * *</code> - Every 15 minutes</li>
              <li><code className="bg-muted px-2 py-1 rounded">0 9 * * 1-5</code> - Weekdays at 9:00 AM</li>
              <li><code className="bg-muted px-2 py-1 rounded">0 0 1 * *</code> - First of every month</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground mt-4">
            Each cron job includes a prompt that gets sent to the agent on schedule. Perfect for
            periodic checks, reports, or maintenance tasks.
          </p>
        </div>
      ),
    },
    {
      id: "usage",
      title: "Usage & Costs",
      icon: DollarSign,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Track token usage and API costs across all gateways and agents in real-time.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Metrics Tracked:</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>• Total tokens used (input + output)</li>
              <li>• Estimated costs per provider (OpenAI, Anthropic, etc.)</li>
              <li>• Per-agent usage breakdown</li>
              <li>• Per-session cost tracking</li>
              <li>• Historical trends and graphs</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Cost calculations are estimates based on current provider pricing. Actual costs may vary
            slightly based on your billing arrangement.
          </p>
        </div>
      ),
    },
    {
      id: "approvals",
      title: "Approval Center",
      icon: Shield,
      content: (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Review and approve or reject execution requests from agents before they run.
          </p>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3">Approval Types:</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>• Shell command execution (ask mode)</li>
              <li>• File modifications outside workspace</li>
              <li>• Network requests to new domains</li>
              <li>• External API calls</li>
            </ul>
          </div>

          <p className="text-sm text-muted-foreground">
            Configure approval requirements in each gateway's security settings. Approvals can be
            global (all commands) or specific to certain patterns.
          </p>
        </div>
      ),
    },
    {
      id: "troubleshooting",
      title: "Troubleshooting",
      icon: AlertTriangle,
      content: (
        <div className="space-y-4">
          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
              <Wifi className="w-4 h-4" />
              Gateway Connection Issues
            </h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <strong className="text-foreground">Gateway offline:</strong> Ensure the OpenClaw
                Gateway service is running on the target system
              </li>
              <li>
                <strong className="text-foreground">Authentication failed:</strong> Verify the
                OPENCLAW_AUTH_TOKEN in your .env file matches the gateway
              </li>
              <li>
                <strong className="text-foreground">Network error:</strong> Check firewall rules
                and ensure port 18789 (default) is accessible
              </li>
            </ul>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
              <Terminal className="w-4 h-4" />
              Gateway Configuration
            </h4>
            <p className="text-sm text-muted-foreground mb-2">
              Set the <code className="bg-muted px-1 rounded">OPENCLAW_GATEWAYS</code> environment
              variable with a JSON array:
            </p>
            <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
{`[
  {
    "id": "c3po",
    "name": "C3PO",
    "url": "ws://mac-mini.local:18789",
    "token": "your-auth-token"
  },
  {
    "id": "r2d2",
    "name": "R2D2",
    "url": "ws://pi.local:18789",
    "token": "other-auth-token"
  }
]`}
            </pre>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              Required Scopes
            </h4>
            <p className="text-sm text-muted-foreground mb-2">
              Your auth token must have these scopes:
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <Badge variant="outline">agents.*</Badge>
              <Badge variant="outline">sessions.*</Badge>
              <Badge variant="outline">cron.*</Badge>
              <Badge variant="outline">chat.*</Badge>
              <Badge variant="outline">config.*</Badge>
              <Badge variant="outline">status</Badge>
              <Badge variant="outline">health</Badge>
              <Badge variant="outline">usage.*</Badge>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "faq",
      title: "FAQ",
      icon: HelpCircle,
      content: (
        <div className="space-y-4">
          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-2">Q: Can I connect to remote gateways?</h4>
            <p className="text-sm text-muted-foreground">
              Yes! Just ensure the gateway URL is accessible from where Mission Control runs.
              Use SSH tunnels or VPNs for secure remote access.
            </p>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-2">Q: How do I add a new gateway?</h4>
            <p className="text-sm text-muted-foreground">
              Update the OPENCLAW_GATEWAYS environment variable with the new gateway details,
              then restart Mission Control.
            </p>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-2">Q: Can agents on different gateways communicate?</h4>
            <p className="text-sm text-muted-foreground">
              Not directly. Each gateway is independent. Use Mission Control to coordinate work
              across gateways or set up shared channels/webhooks.
            </p>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-2">Q: How often does data refresh?</h4>
            <p className="text-sm text-muted-foreground">
              Most views refresh on demand. The live terminal and chat stream in real-time via
              WebSocket events. Use the refresh button to manually update any view.
            </p>
          </div>

          <div className="border border-border rounded-lg p-4 bg-muted/20">
            <h4 className="font-bold text-sm mb-2">Q: Is my data secure?</h4>
            <p className="text-sm text-muted-foreground">
              All communication uses WebSocket connections with token-based authentication.
              Deploy Mission Control on your private network for maximum security. Never expose
              gateways or Mission Control directly to the public internet without proper security.
            </p>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="border-b border-border bg-card/50 px-6 py-4">
        <div className="flex items-center gap-3">
          <BookOpen className="w-6 h-6 text-primary" />
          <div>
            <h2 className="text-xl font-bold">Help & Documentation</h2>
            <p className="text-sm text-muted-foreground">
              Learn how to use Mission Control and troubleshoot issues
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6 max-w-4xl mx-auto">
          <div className="space-y-3">
            {sections.map((section) => {
              const Icon = section.icon;
              const isExpanded = expandedSection === section.id;

              return (
                <div
                  key={section.id}
                  className="border border-border rounded-lg bg-card/30 overflow-hidden"
                >
                  <button
                    onClick={() =>
                      setExpandedSection(isExpanded ? null : section.id)
                    }
                    className="w-full px-6 py-4 flex items-center justify-between hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-5 h-5 text-primary" />
                      <h3 className="font-bold text-lg text-left">{section.title}</h3>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 shrink-0" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="border-t border-border px-6 py-5 bg-background/50">
                      {section.content}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </ScrollArea>
    </div>
  );
}
