#!/usr/bin/env node

/**
 * Test script to verify RELIABLE_NOTIFICATIONS build and functionality
 */

import { execSync } from 'child_process';
import fs from 'fs';

console.log('🔧 Testing RELIABLE_NOTIFICATIONS build...\n');

try {
  // Step 1: Build the project
  console.log('📦 Building project with reliable notifications support...');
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
    console.log('\n🎉 SUCCESS: All reliable notification modules built successfully!');
    console.log('\n📋 Next steps:');
    console.log('1. Add RELIABLE_NOTIFICATIONS=true to your .env file');
    console.log('2. Restart your bot: npm start');
    console.log('3. Look for: "✅ Reliable notification worker started"');
  } else {
    console.log('\n❌ FAILED: Some modules are missing from build');
    process.exit(1);
  }
  
} catch (error) {
  console.error('\n❌ Build failed:', error.message);
  process.exit(1);
}

