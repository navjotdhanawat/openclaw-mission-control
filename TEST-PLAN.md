# Mission Control — Comprehensive Test Plan

## Root Cause Analysis
The dashboard connects to the gateway (shows "Online") but **all API calls fail** with `missing scope: operator.read`. 

**Issues identified:**
1. **Wrong scopes**: Client sends `scopes: ["operator.admin"]` — should be `["operator.read", "operator.write"]` per gateway protocol docs
2. **Missing device auth**: Client omits `device` identity — gateway may require it for non-local connections
3. **Connect handshake ack swallowed**: The `handleMessage` method skips `status: "accepted"` responses, which includes the `hello-ok` from connect — so the client may think it's authenticated when it isn't properly
4. **Multi-gateway not loading**: `.env.local` has `OPENCLAW_GATEWAYS` but server may not be reading it (0 agents = connection failing silently)

## Test Categories

### T1: WebSocket Connection & Auth
- [ ] T1.1: Client connects and receives `connect.challenge` event
- [ ] T1.2: Client sends `connect` request with correct scopes (`operator.read`, `operator.write`)
- [ ] T1.3: Client receives `hello-ok` response and marks as authenticated
- [ ] T1.4: Connection works with gateway token auth
- [ ] T1.5: Connection to R2D2 (10.0.0.101:18789) works over LAN
- [ ] T1.6: Reconnection works after disconnect

### T2: Agent Management
- [ ] T2.1: `/api/openclaw/agents` returns list of configured agents (expect 20+)
- [ ] T2.2: Agent cards show correct names, models, status
- [ ] T2.3: Agent creation works (via `agents.create` gateway method)
- [ ] T2.4: Agent deletion works
- [ ] T2.5: Agent file editing (SOUL.md etc.) works

### T3: Session Management
- [ ] T3.1: `/api/openclaw/sessions` returns active sessions
- [ ] T3.2: Session details show token usage, model, provider
- [ ] T3.3: Session reset works
- [ ] T3.4: Session delete works

### T4: Cron Job Management
- [ ] T4.1: `/api/openclaw/cron` returns cron jobs (expect several configured)
- [ ] T4.2: Cron job enable/disable toggle works
- [ ] T4.3: Cron job creation works
- [ ] T4.4: Cron job deletion works

### T5: Chat / Terminal
- [ ] T5.1: Chat send delivers message to agent session
- [ ] T5.2: Chat history retrieval works
- [ ] T5.3: Real-time streaming events work (agent responses appear live)

### T6: Status & Dashboard
- [ ] T6.1: Total Agents count is accurate
- [ ] T6.2: Cron Jobs count is accurate
- [ ] T6.3: Gateway status shows "Online" with correct URL
- [ ] T6.4: Multi-gateway: both C3PO and R2D2 show in status

### T7: Multi-Gateway
- [ ] T7.1: `OPENCLAW_GATEWAYS` env var parsed correctly
- [ ] T7.2: Both gateways connect successfully
- [ ] T7.3: Agent list shows agents from BOTH gateways with gateway badges
- [ ] T7.4: Task dispatch targets specific gateway
- [ ] T7.5: Gateway selector in UI works

### T8: Task Board (Kanban)
- [ ] T8.1: Tasks load from SQLite database
- [ ] T8.2: Task creation works and persists
- [ ] T8.3: Task status transitions (backlog → active → done)
- [ ] T8.4: Task dispatch to agent works
- [ ] T8.5: Gateway ID stored with task

## Fix Priority (ordered)
1. **Fix scopes** in `openclaw-client.ts` connect request → `["operator.read", "operator.write"]`
2. **Fix hello-ok handling** — don't skip `status: "accepted"` for connect response
3. **Enable `controlUi.allowInsecureAuth`** on gateway (or add device identity to client)
4. **Verify multi-gateway env parsing** — ensure Next.js loads `OPENCLAW_GATEWAYS` from `.env.local`
5. **Test all API routes** end-to-end after fixes
6. **Build and redeploy**

## Validation
After fixes, run: `curl http://127.0.0.1:3001/api/openclaw/status` — should show `agentCount > 0` and `cronJobCount > 0`.
