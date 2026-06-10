#!/usr/bin/env node

/**
 * Fix build script - ensures reliable notifications modules are built
 */

import { execSync } from 'child_process';
import fs from 'fs';

console.log('🔧 Fixing RELIABLE_NOTIFICATIONS build...\n');

try {
  // Step 1: Build the project
  console.log('📦 Building project...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Step 2: Check if all required modules are built
  const requiredFiles = [
    'dist/models/trade.js',
    'dist/models/outbox.js', 
    'dist/lib/tradeStateMachine.js',
    'dist/lib/notificationQueue.js',
    'dist/workers/notificationWorker.js'
  ];
  
  console.log('\n🔍 Checking built files...');
  let allFilesExist = true;
  
  for (const file of requiredFiles) {
    if (fs.existsSync(file)) {
      console.log(`✅ ${file}`);
    } else {
      console.log(`❌ ${file} - MISSING`);
      allFilesExist = false;
    }
  }
  
  if (allFilesExist) {
    console.log('\n🎉 SUCCESS: All reliable notification modules built!');
    console.log('\n📋 You can now run: npm run dev');
    console.log('   And the RELIABLE_NOTIFICATIONS=true will work properly');
  } else {
    console.log('\n❌ FAILED: Some modules are missing from build');
    process.exit(1);
  }
  
} catch (error) {
  console.error('\n❌ Build failed:', error.message);
  process.exit(1);
}

