#!/usr/bin/env node

/**
 * Simple test runner for notification reliability tests
 * Usage: node tests/run-tests.js
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('🧪 PHASE 2 — ISOLATED NOTIFICATION RELIABILITY TESTS');
console.log('================================================\n');

// Build the project first
console.log('📦 Building project...');
const buildProcess = spawn('npm', ['run', 'build'], { 
  cwd: path.join(__dirname, '..'),
  stdio: 'inherit' 
});

buildProcess.on('close', (buildCode) => {
  if (buildCode !== 0) {
    console.error('❌ Build failed');
    process.exit(1);
  }
  
  console.log('✅ Build completed\n');
  console.log('🚀 Running notification reliability tests...\n');
  
  // Run the tests
  const testProcess = spawn('npx', ['jest', '--config', 'tests/jest.config.js'], {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
    env: { ...process.env, VERBOSE_TESTS: '1' }
  });
  
  testProcess.on('close', (testCode) => {
    if (testCode === 0) {
      console.log('\n✅ All notification reliability tests passed!');
    } else {
      console.log('\n❌ Some tests failed - this helps us identify the issues');
    }
    process.exit(testCode);
  });
});
