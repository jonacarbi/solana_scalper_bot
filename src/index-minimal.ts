console.log('🚀 Starting Minimal Test...');
console.log('✅ Basic execution works');

// Test each import individually
console.log('📥 Testing CONFIG...');
import { CONFIG } from './config.js';
console.log('✅ CONFIG OK');

console.log('📥 Testing DB...');
import { logTrade } from './db.js';
console.log('✅ DB OK');

console.log('📥 Testing EXECUTOR...');
import { getAllBalances } from './executor.js';
console.log('✅ EXECUTOR OK');

console.log('📥 Testing DATA...');
import { loadSnapshots } from './data.js';
console.log('✅ DATA OK');

console.log('📥 Testing STRATEGY...');
import { generateSignals } from './strategy.js';
console.log('✅ STRATEGY OK');

console.log('🎉 All imports successful - bot should start immediately');










