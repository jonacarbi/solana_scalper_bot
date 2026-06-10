#!/usr/bin/env node
/**
 * Deployment Test Script for Solana Scalper Bot
 * Verifies all systems are working before live trading
 */

import { spawn } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import Database from 'better-sqlite3';

console.log('🔍 SOLANA SCALPER BOT - DEPLOYMENT TEST\n');

let passed = 0;
let failed = 0;

function test(name, condition, critical = false) {
  if (condition) {
    console.log(`✅ ${name}`);
    passed++;
  } else {
    console.log(`❌ ${name}`);
    failed++;
    if (critical) {
      console.log(`🛑 CRITICAL FAILURE: Cannot continue without ${name}`);
      process.exit(1);
    }
  }
}

// Test 1: Check .env file exists
console.log('📋 Configuration Tests');
test('Environment file exists', existsSync('.env'), true);

// Test 2: Check if we can parse config
let config = null;
try {
  // Load dotenv manually for testing
  const envContent = readFileSync('.env', 'utf8');
  const envVars = {};
  for (const line of envContent.split('\n')) {
    const [key, ...valueParts] = line.split('=');
    if (key && valueParts.length) {
      envVars[key.trim()] = valueParts.join('=').trim();
    }
  }
  
  test('PRIVATE_KEY configured', envVars.PRIVATE_KEY && envVars.PRIVATE_KEY.includes('['));
  test('PUBLIC_KEY configured', envVars.PUBLIC_KEY && envVars.PUBLIC_KEY.length > 20);
  test('TOKENS configured', envVars.TOKENS && envVars.TOKENS.includes('['));
  test('RPC_URL configured', envVars.RPC_URL && envVars.RPC_URL.includes('http'));
} catch (error) {
  test('Configuration parsing', false, true);
}

// Test 3: Database initialization
console.log('\n💾 Database Tests');
try {
  const db = new Database('trades.db');
  test('SQLite database creation', true);
  
  // Test tables exist
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
  const tableNames = tables.map(t => t.name);
  test('Trades table exists', tableNames.includes('trades'));
  test('Positions table exists', tableNames.includes('positions'));
  
  db.close();
} catch (error) {
  test('Database initialization', false);
}

// Test 4: Python ML Integration
console.log('\n🧠 ML Integration Tests');
const pythonTest = new Promise((resolve) => {
  const python = spawn('python3', ['-c', 'import json, sys, numpy; print("Python OK")'], {
    stdio: 'pipe'
  });
  
  python.on('close', (code) => {
    test('Python 3 available', code === 0);
    test('NumPy available', code === 0);
    resolve(code === 0);
  });
  
  setTimeout(() => {
    python.kill();
    test('Python dependencies', false);
    resolve(false);
  }, 3000);
});

// Test 5: ML Script execution
const mlTest = new Promise((resolve) => {
  const testData = JSON.stringify({
    price_change_5m: 0.03,
    vol_spike: 2.0,
    trades_1m: 25,
    liquidity_usd: 100000,
    turnover_ratio: 0.08,
    base_position_size: 2.5
  });
  
  const python = spawn('python3', ['ml_signals.py'], {
    stdio: 'pipe'
  });
  
  let output = '';
  python.stdout.on('data', (data) => {
    output += data.toString();
  });
  
  python.on('close', (code) => {
    try {
      const result = JSON.parse(output);
      test('ML script execution', code === 0 && result.entry_score !== undefined);
      test('ML signal generation', result.entry_score >= 0 && result.entry_score <= 1);
      resolve(true);
    } catch {
      test('ML script output parsing', false);
      resolve(false);
    }
  });
  
  python.stdin.write(testData);
  python.stdin.end();
  
  setTimeout(() => {
    python.kill();
    test('ML script timeout', false);
    resolve(false);
  }, 5000);
});

// Test 6: Network connectivity
console.log('\n🌐 Network Tests');
const networkTests = [
  fetch('https://api.dexscreener.com/latest/dex/tokens/DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw')
    .then(r => test('DexScreener API', r.ok))
    .catch(() => test('DexScreener API', false)),
    
  fetch('https://quote-api.jup.ag/v6/quote?inputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&outputMint=So11111111111111111111111111111111111111112&amount=1000000')
    .then(r => test('Jupiter API', r.ok))
    .catch(() => test('Jupiter API', false))
];

// Wait for all async tests
Promise.all([pythonTest, mlTest, ...networkTests]).then(() => {
  console.log('\n📊 TEST SUMMARY');
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  
  if (failed === 0) {
    console.log('\n🎉 ALL SYSTEMS GO! Bot is ready for deployment.');
    console.log('\n🚀 To start trading:');
    console.log('   npm run dev     # Start the bot');
    console.log('   npm run monitor # Monitor performance');
  } else {
    console.log('\n⚠️  Some tests failed. Please fix issues before deployment.');
    console.log('\n📚 Check PRODUCTION_GUIDE.md for troubleshooting.');
  }
  
  process.exit(failed > 0 ? 1 : 0);
});

console.log('\n⏳ Running async tests...');












