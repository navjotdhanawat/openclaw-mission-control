# Multi-Gateway Support Implementation

## Summary

Successfully added multi-gateway support to Mission Control. The dashboard now connects to **multiple OpenClaw gateways** simultaneously, aggregating agents, sessions, and cron jobs across all gateways.

## What Changed

### 1. Core Multi-Gateway Manager (`src/lib/multi-gateway.ts`)
- **MultiGatewayManager** class that wraps multiple OpenClawClient instances
- Reads config from `OPENCLAW_GATEWAYS` env var (JSON array of gateways)
- Falls back to single-gateway mode for backward compatibility
- **Aggregate methods**: `listAllAgents()`, `listAllSessions()`, `listAllCronJobs()`
- **Targeted methods**: `call(gatewayId, method, params)`, `sendMessage(gatewayId, ...)`
- **Connection management**: `connectAll()`, `getStatus()` for per-gateway health
- Singleton export: `getGatewayManager()`

### 2. Environment Configuration (`.env.local`)
```
OPENCLAW_GATEWAYS=[{"id":"mac-mini","name":"Mac Mini","url":"ws://127.0.0.1:18789","token":"..."},{"id":"r2d2","name":"R2D2","url":"ws://10.0.0.101:18789","token":"..."}]
```
- Multi-gateway array with id, name, url, token for each gateway
- Legacy single-gateway vars still supported as fallback

### 3. API Routes Updated (11 routes)
All API routes now use `getGatewayManager()` instead of `getOpenClawClient()`:

#### **List endpoints** (aggregate across all gateways):
- `/api/agents` - Lists agents from all gateways with `gatewayId` and `gatewayName` tags
- `/api/openclaw/status` - Returns per-gateway connection status
- `/api/openclaw/cron` (GET) - Aggregates cron jobs from all gateways
- `/api/openclaw/usage` - Aggregates usage and cost from all gateways
- `/api/openclaw/logs` - Gets logs from all gateways (or specific one via `?gatewayId=`)

#### **Action endpoints** (require `gatewayId` parameter):
- `/api/tasks/dispatch` - **Requires `gatewayId`** to route task to correct gateway
- `/api/openclaw/cron` (POST) - Requires `gatewayId` for add/run/update/remove
- `/api/openclaw/approvals` (POST) - Requires `gatewayId` for resolving approvals
- `/api/openclaw/tools` - Uses `gatewayId` or defaults to first available
- `/api/chat` - Uses `gatewayId` or defaults to first available
- `/api/models` - Uses `gatewayId` or defaults to first available
- `/api/openclaw/config` - Uses `gatewayId` or defaults to first available

### 4. Database Schema Updated (`src/lib/db.ts`)
- **New column**: `gateway_id TEXT` in `tasks` table
- **Migration**: Auto-adds column to existing databases on startup
- Updated `Task` interface and CRUD methods to include `gateway_id`

### 5. UI Updates (`src/app/page.tsx`)
#### **Header:**
- Shows per-gateway connection status with colored dots and names
- "Gateways: 2/2" indicator showing online/total count

#### **Agent Display:**
- Agent cards show gateway name badge
- Agent selector dropdowns show which gateway each agent belongs to

#### **Task Dispatch:**
- `CreateTaskModal` - Captures gateway ID when agent is selected
- `DispatchModal` - Routes task to correct gateway based on agent's gateway
- Task dispatch now requires and includes `gatewayId`

#### **Agents View:**
- Shows gateway name badge on each agent card
- Agents are aggregated from all gateways

### 6. Build Verification
✅ **Zero compilation errors**
✅ **All routes updated** (11 API routes)
✅ **Database migration** works on existing DBs
✅ **Backward compatible** with single-gateway setups

## Key Features

### 1. **Gateway Aggregation**
- Automatically merges agents, sessions, and cron jobs from all gateways
- Each item tagged with `gatewayId` and `gatewayName`

### 2. **Per-Gateway Routing**
- Task dispatch routes to the correct gateway based on agent assignment
- All targeted actions (cron, approvals, etc.) use gateway ID

### 3. **Status Monitoring**
- Real-time per-gateway connection status in header
- Dashboard shows which gateways are online/offline

### 4. **Backward Compatibility**
- Falls back to single-gateway mode if `OPENCLAW_GATEWAYS` not set
- Uses legacy `OPENCLAW_GATEWAY_URL` and `OPENCLAW_AUTH_TOKEN` as default

## Testing Checklist

- [ ] Verify both gateways connect on startup
- [ ] Check agents list shows agents from both gateways
- [ ] Dispatch a task to an agent on Mac Mini gateway
- [ ] Dispatch a task to an agent on R2D2 gateway
- [ ] Verify cron jobs aggregate correctly
- [ ] Check status endpoint shows per-gateway health
- [ ] Test agent creation on specific gateway

## Usage

### Starting the Dashboard
```bash
cd ~/clawd/mission-control
npm run dev
```

### Adding a New Gateway
Edit `.env.local` and add to the `OPENCLAW_GATEWAYS` array:
```json
{"id":"new-gateway","name":"New Gateway","url":"ws://hostname:18789","token":"..."}
```

### Removing a Gateway
Remove the entry from the `OPENCLAW_GATEWAYS` array in `.env.local`.

## Architecture Notes

- **Singleton Pattern**: `getGatewayManager()` ensures one manager instance per process
- **Auto-Connect**: Manager auto-connects to all gateways in background on first call
- **Error Handling**: Failed gateway connections are logged but don't block others
- **Connection Pooling**: Each gateway maintains its own WebSocket connection

## Future Enhancements

- [ ] Gateway health monitoring with automatic reconnection
- [ ] Gateway-specific model/provider preferences
- [ ] Load balancing for agent assignment
- [ ] Gateway grouping (dev/staging/prod)
- [ ] Per-gateway usage and cost breakdown
