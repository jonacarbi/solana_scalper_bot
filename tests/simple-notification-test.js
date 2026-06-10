#!/usr/bin/env node

/**
 * PHASE 2 — SIMPLE NOTIFICATION RELIABILITY TEST
 * 
 * Direct test without Jest to reproduce notification issues
 */

console.log('🧪 PHASE 2 — ISOLATED NOTIFICATION RELIABILITY TEST');
console.log('=================================================\n');

// Mock the getAllBalances function to prevent real RPC calls
const mockGetAllBalances = () => Promise.resolve({
  usdc: 100.0,
  sol: 0.01,
  totalUSD: 100.5
});

// Simple test framework
class SimpleTest {
  constructor(name) {
    this.name = name;
    this.passed = 0;
    this.failed = 0;
  }
  
  async expect(actual, expected, message) {
    if (actual === expected) {
      console.log(`✅ ${message}`);
      this.passed++;
    } else {
      console.log(`❌ ${message}`);
      console.log(`   Expected: ${expected}, Got: ${actual}`);
      this.failed++;
    }
  }
  
  summary() {
    console.log(`\n📊 ${this.name} Results:`);
    console.log(`   ✅ Passed: ${this.passed}`);
    console.log(`   ❌ Failed: ${this.failed}`);
    return this.failed === 0;
  }
}

async function runNotificationTest() {
  const test = new SimpleTest('Notification Reliability');
  
  try {
    console.log('📦 Building project first...');
    
    // Import built modules
    const { TelegramNotifier } = await import('../dist/telegram.js');
    
    console.log('✅ Modules loaded successfully\n');
    
    // Create a test notifier
    const notifier = new TelegramNotifier('test-token', 'test-chat');
    
    // Mock the internal methods to capture calls instead of sending real messages
    let messagesSent = 0;
    let lastMessage = '';
    
    const originalSendMessage = notifier.sendMessage;
    notifier.sendMessage = async function(message) {
      messagesSent++;
      lastMessage = message;
      console.log(`📤 Mock message sent (#${messagesSent}): ${message.substring(0, 50)}...`);
      return Promise.resolve();
    };
    
    // Replace getAllBalances in the telegram module
    const telegramModule = await import('../dist/telegram.js');
    
    console.log('🧪 TEST 1: Duplicate sell notification prevention');
    console.log('Simulating rapid duplicate sell calls...\n');
    
    const token = 'TESTTOKEN';
    const amount = 100;
    const price = 0.5;
    const usdcReceived = 50;
    
    // Reset counters
    messagesSent = 0;
    
    // Simulate rapid duplicate calls (the race condition we identified)
    const startTime = Date.now();
    const promise1 = notifier.notifySell(token, amount, price, usdcReceived);
    const promise2 = notifier.notifySell(token, amount, price, usdcReceived);
    
    console.log('⏳ Waiting for both notification calls to complete...');
    await Promise.all([promise1, promise2]);
    
    const endTime = Date.now();
    console.log(`⏱️  Total time: ${endTime - startTime}ms\n`);
    
    // Test expectation: Only 1 message should be sent due to internal locking
    await test.expect(messagesSent, 1, 'Should send only 1 message for duplicate sell notifications');
    
    console.log('🧪 TEST 2: Buy notification test');
    messagesSent = 0;
    
    const buyPromise1 = notifier.notifyBuy(token, amount, price, 50);
    const buyPromise2 = notifier.notifyBuy(token, amount, price, 50);
    
    await Promise.all([buyPromise1, buyPromise2]);
    
    await test.expect(messagesSent, 1, 'Should send only 1 message for duplicate buy notifications');
    
    return test.summary();
    
  } catch (error) {
    console.error('❌ Test failed with error:', error.message);
    console.error('Stack:', error.stack);
    return false;
  }
}

// Run the test
runNotificationTest().then(success => {
  if (success) {
    console.log('\n🎉 All tests passed! Notification deduplication is working.');
  } else {
    console.log('\n⚠️  Some tests failed - this confirms the notification reliability issues.');
  }
  process.exit(success ? 0 : 1);
}).catch(error => {
  console.error('💥 Test runner failed:', error);
  process.exit(1);
});

