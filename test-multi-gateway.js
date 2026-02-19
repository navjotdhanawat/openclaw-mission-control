#!/usr/bin/env node

/**
 * Multi-Gateway Verification Script
 * Tests that Mission Control can connect to multiple gateways
 */

const { getGatewayManager } = require('./src/lib/multi-gateway.ts');

async function test() {
  console.log('🔍 Testing Multi-Gateway Support...\n');

  try {
    // Get the manager
    const manager = getGatewayManager();
    console.log('✓ Gateway manager initialized');

    // Connect to all gateways
    console.log('\n📡 Connecting to gateways...');
    await manager.connectAll();

    // Get status
    const status = manager.getStatus();
    console.log(`\n📊 Gateway Status:`);
    for (const gw of status) {
      const icon = gw.connected ? '✓' : '✗';
      const color = gw.connected ? '\x1b[32m' : '\x1b[31m';
      console.log(`  ${color}${icon}\x1b[0m ${gw.name} (${gw.id}) - ${gw.url}`);
    }

    const connectedCount = status.filter(g => g.connected).length;
    console.log(`\n📈 ${connectedCount}/${status.length} gateways online`);

    // List agents
    console.log('\n🤖 Fetching agents from all gateways...');
    const agents = await manager.listAllAgents();
    console.log(`Found ${agents.length} total agents:`);
    for (const agent of agents) {
      console.log(`  - ${agent.name || agent.id} @ ${agent.gatewayName} (${agent.gatewayId})`);
    }

    // List cron jobs
    console.log('\n⏰ Fetching cron jobs from all gateways...');
    const cronJobs = await manager.listAllCronJobs();
    console.log(`Found ${cronJobs.length} total cron jobs`);

    console.log('\n✅ Multi-gateway test completed successfully!');
  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    process.exit(1);
  }
}

test();
