#!/usr/bin/env node
/**
 * Test signal generation with current tokens
 */

import { CONFIG } from './src/config.ts';
import { loadSnapshots } from './src/data.ts';
import { updateBaselines, generateSignals } from './src/strategy.ts';

console.log('🧪 TESTING SIGNAL GENERATION');
console.log(`Tokens to test: ${CONFIG.TOKENS.length}`);

async function testSignals() {
  try {
    // Load data
    console.log('\n📥 Loading market data...');
    const snaps = await loadSnapshots(CONFIG.TOKENS);
    console.log(`Loaded ${snaps.length} snapshots`);
    
    // Show raw data
    console.log('\n📊 Raw market data:');
    for (const snap of snaps) {
      console.log(`${snap.mint.substring(0,8)}: Price=$${snap.priceUsd?.toFixed(6) || 'N/A'} | Vol5m=$${snap.vol5m} | Liq=$${snap.liquidityUsd} | Trades1m=${snap.trades1m}`);
    }
    
    // Update baselines
    console.log('\n⚙️ Updating baselines...');
    updateBaselines(snaps);
    
    // Generate signals
    console.log('\n🎯 Generating signals...');
    const signals = generateSignals(snaps);
    
    if (signals.length > 0) {
      console.log(`\n✅ Generated ${signals.length} signals:`);
      for (const sig of signals) {
        console.log(`  🚀 ${sig.mint.substring(0,8)}: ${sig.reason}`);
      }
    } else {
      console.log('\n❌ No signals generated');
      console.log('\n🔍 Let\'s check why...');
      
      for (const snap of snaps) {
        if (!snap.priceUsd) {
          console.log(`  ⚠️ ${snap.mint.substring(0,8)}: No price data`);
          continue;
        }
        
        if (snap.liquidityUsd < 5_000) {
          console.log(`  ⚠️ ${snap.mint.substring(0,8)}: Liquidity too low: $${snap.liquidityUsd}`);
          continue;
        }
        
        if (snap.liquidityUsd > 50_000_000) {
          console.log(`  ⚠️ ${snap.mint.substring(0,8)}: Liquidity too high: $${snap.liquidityUsd}`);
          continue;
        }
        
        console.log(`  ✅ ${snap.mint.substring(0,8)}: Passed basic filters, checking activity...`);
        console.log(`     Vol5m: $${snap.vol5m} | Trades1m: ${snap.trades1m}`);
      }
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

testSignals();

