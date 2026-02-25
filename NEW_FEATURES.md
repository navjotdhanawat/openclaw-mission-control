# Mission Control Phase 2 - New Features Guide

## 🧠 Memory Management

**Access:** Click the Brain icon in the sidebar or navigate to `#memory`

### What It Does
View and edit agent memory files across all your gateways in one place. Memory is how agents maintain context and learn over time.

### Features
- **Agent List (Left Panel)**
  - Expandable agent cards showing file count
  - Gateway badges (C3PO/R2D2) for multi-gateway visibility
  - Click to expand and see all memory files
  
- **File Editor (Right Panel)**
  - Select any file to view content
  - Inline editing with syntax highlighting
  - Save/Cancel buttons with unsaved changes indicator
  - File size display

### Memory File Types Shown
- `MEMORY.md` - Long-term curated memory (main session only)
- `memory/YYYY-MM-DD.md` - Daily activity logs
- `SOUL.md` - Agent identity and behavior
- `AGENTS.md` - Operating procedures

### Use Cases
- Review what an agent remembers
- Edit agent identity files (SOUL.md)
- Update operating procedures (AGENTS.md)
- Browse daily activity logs
- Maintain agent context across sessions

---

## 🔧 Skills Management

**Access:** Click the Wrench icon in the sidebar or navigate to `#skills`

### What It Does
View all installed skills across your gateway infrastructure. Skills extend agent capabilities with specialized tools.

### Features
- **Gateway Groups**
  - Expandable gateway cards
  - Total skills count and enabled count per gateway
  - Gateway identification badges
  
- **Skill Details**
  - Skill name (e.g., `browser-search`, `github-api`)
  - Enabled/Disabled status with color-coded badges
  - Version information
  - Filesystem path
  
- **Dashboard Stats**
  - Total skills across all gateways
  - Total enabled skills count
  - Quick refresh button

### Use Cases
- Audit which skills are installed where
- Verify skill versions across gateways
- Check enabled/disabled status
- Inventory your agent capabilities
- Troubleshoot missing tool errors

---

## 🌿 Antfarm Workflows

**Access:** Click the GitBranch icon in the sidebar or navigate to `#workflows`

### What It Does
Manage and execute multi-agent workflow automation. Antfarm coordinates specialized agents to complete complex tasks.

### Available Workflows
1. **🐛 Bug Fix Workflow** (Red)
   - Triages bugs
   - Investigates root causes
   - Generates fixes
   
2. **💻 Feature Development Workflow** (Blue)
   - Plans features
   - Writes code
   - Tests implementations
   
3. **🔒 Security Audit Workflow** (Purple)
   - Audits code for vulnerabilities
   - Suggests remediations
   - Validates security posture

### Features
- **Workflow Overview**
  - Agent count per workflow
  - Active session count
  - Color-coded workflow type badges
  
- **Start Workflow Dialog**
  - Gateway selection (if multiple available)
  - Task description text area
  - Sends to triager/planner agent automatically
  
- **Activity Monitor**
  - Recent workflow sessions
  - Token usage per session
  - Last activity timestamps
  
- **Workflow Agent Details**
  - View all agents in workflow
  - Model information
  - Gateway assignments

### Use Cases
- Automate bug fixes across codebases
- Coordinate feature development
- Run security audits on schedule
- Track workflow progress
- Distribute work across gateways

---

## 📖 Help & Documentation

**Access:** Click the BookOpen icon in the sidebar or navigate to `#help`

### What It Does
Comprehensive documentation for Mission Control with collapsible sections for easy navigation.

### Documentation Sections

#### 🏗️ Architecture Overview
- Multi-gateway manager explanation
- WebSocket protocol details
- Component architecture

#### 📊 Dashboard & Kanban Board
- Task column descriptions
- Drag-and-drop workflow
- Live terminal usage

#### 💬 Chat Interface
- Direct agent interaction
- Streaming responses
- Session management

#### 🤖 Agent Management
- Creating agents
- Workspace structure
- Configuration options

#### 🧠 Memory Management
- Memory file types explained
- MEMORY.md vs daily logs
- Editing guidelines

#### 🔧 Skills Management
- What skills are
- Installation info
- Version management

#### 🌿 Antfarm Workflows
- Workflow types
- Starting workflows
- Coordination patterns

#### ⏰ Scheduled Tasks
- Cron expression examples
- Common schedules
- Agent automation

#### 💰 Usage & Costs
- Token tracking
- Cost estimation
- Provider breakdowns

#### 🛡️ Approval Center
- Execution approvals
- Security settings
- Approval types

#### ⚠️ Troubleshooting
- Connection issues
- Gateway configuration
- Required scopes
- Common errors

#### ❓ FAQ
- Remote gateway access
- Adding new gateways
- Cross-gateway communication
- Data security

### Features
- **Collapsible Sections** - Click to expand/collapse
- **Icon Navigation** - Quick visual identification
- **Code Examples** - Configuration snippets
- **Badge Displays** - Visual references
- **Troubleshooting Guides** - Step-by-step solutions

---

## 🎨 Design Consistency

All new pages maintain Mission Control's aesthetic:
- **Dark theme** with cyberpunk terminal vibes
- **Gateway badges** (C3PO green, R2D2 blue) everywhere
- **Hover effects** on interactive elements
- **Loading states** with spinners
- **Empty states** with helpful messages
- **Color-coded status** (green=good, red=warning, purple=special)

---

## 🔌 Technical Integration

### Multi-Gateway Support
All pages are gateway-aware:
- Data is aggregated from all connected gateways
- Gateway badges identify data sources
- Operations target specific gateways
- Connection status is visible

### API Methods Used
```typescript
// Memory Management
agents.files.list({ agentId })
agents.files.get({ agentId, name })
agents.files.set({ agentId, name, content })

// Skills Management
skills.status()

// Workflows
agents.list()
sessions.list()
chat.send({ sessionKey, message })
```

### Error Handling
- Graceful fallbacks for disconnected gateways
- Clear error messages
- Retry buttons
- Loading skeletons

---

## 🚀 Getting Started

1. **Start Mission Control**
   ```bash
   cd ~/clawd/mission-control
   npm run dev
   ```

2. **Ensure Gateways Connected**
   - Check header status indicator
   - Green dot = all connected
   - Red dot = some offline

3. **Explore New Features**
   - Click sidebar icons to navigate
   - Refresh data with refresh buttons
   - Expand/collapse sections as needed

4. **Try It Out**
   - View agent memories in Memory page
   - Check installed skills in Skills page
   - Start a workflow in Workflows page
   - Read documentation in Help page

---

## 💡 Pro Tips

- **Memory Management:** Edit SOUL.md to change agent personality
- **Skills:** Check Skills page before troubleshooting "tool not found" errors
- **Workflows:** Start small tasks first to test workflow coordination
- **Help:** Bookmark Help page for quick reference during troubleshooting

---

## 📝 Notes

- All changes save immediately (no page reload needed)
- Memory edits update the agent's workspace directly
- Workflow sessions appear in Sessions view
- Gateway connection status updates automatically

---

**Phase 2 Complete!** 🎉

You now have comprehensive visibility and control over:
- Agent memories and identity
- Installed capabilities (skills)
- Multi-agent workflows (Antfarm)
- Full documentation and troubleshooting

Happy automating! 🤖
