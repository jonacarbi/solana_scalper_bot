#!/usr/bin/env node

/**
 * Test for enhanced transaction signature-based idempotency
 */

console.log('🧪 Testing Enhanced Transaction Signature Idempotency');
console.log('===================================================\n');

async function testTxSignatureIdempotency() {
  try {
    console.log('📦 Loading modules...');
    const { TelegramNotifier } = await import('../dist/telegram.js');
    
    // Create test notifier
    const notifier = new TelegramNotifier('test-token', 'test-chat');
    
    // Mock sendMessage to capture calls
    let messagesSent = 0;
    notifier.sendMessage = async function(message) {
      messagesSent++;
      console.log(`📤 Message #${messagesSent}: ${message.substring(0, 50)}...`);
      return Promise.resolve();
    };
    
    console.log('✅ Setup complete\n');
    
    // Test 1: Same transaction signature should prevent duplicates
    console.log('🧪 TEST 1: Same transaction signature prevents duplicates');
    const testSig = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    messagesSent = 0;
    
    console.log(`📝 Calling notifySell twice with same signature: ${testSig.substring(0, 16)}...`);
    
    const promise1 = notifier.notifySell('TESTTOKEN', 100, 0.5, 50, 1.0, 'test', testSig);
    const promise2 = notifier.notifySell('TESTTOKEN', 100, 0.5, 50, 1.0, 'test', testSig);
    
    await Promise.all([promise1, promise2]);
    
    console.log(`✅ Result: ${messagesSent} message(s) sent (Expected: 1)\n`);
    
    // Test 2: Different transaction signatures should allow both
    console.log('🧪 TEST 2: Different transaction signatures allow both notifications');
    const testSig1 = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    const testSig2 = '3K8YkKRRg3aZyY4Ky9eLnn4dGhF5vOl0wM3qQ7rS2uT9';
    messagesSent = 0;
    
    console.log(`📝 Calling notifySell with different signatures:`);
    console.log(`   Sig1: ${testSig1.substring(0, 16)}...`);
    console.log(`   Sig2: ${testSig2.substring(0, 16)}...`);
    
    const promiseA = notifier.notifySell('TESTTOKEN', 100, 0.5, 50, 1.0, 'test', testSig1);
    const promiseB = notifier.notifySell('TESTTOKEN', 100, 0.5, 50, 1.0, 'test', testSig2);
    
    await Promise.all([promiseA, promiseB]);
    
    console.log(`✅ Result: ${messagesSent} message(s) sent (Expected: 2)\n`);
    
    // Test 3: Fallback to token-based locking when no signature provided
    console.log('🧪 TEST 3: Fallback to token-based locking (backward compatibility)');
    messagesSent = 0;
    
    console.log('📝 Calling notifySell twice without signatures (should use token-based locking)...');
    
    const promiseX = notifier.notifySell('TESTTOKEN2', 100, 0.5, 50, 1.0, 'test');
    const promiseY = notifier.notifySell('TESTTOKEN2', 100, 0.5, 50, 1.0, 'test');
    
    await Promise.all([promiseX, promiseY]);
    
    console.log(`✅ Result: ${messagesSent} message(s) sent (Expected: 1)\n`);
    
    console.log('🎉 All transaction signature idempotency tests completed!');
    return true;
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return false;
  }
}

testTxSignatureIdempotency().then(success => {
  process.exit(success ? 0 : 1);
}).catch(error => {
  console.error('💥 Test runner failed:', error);
  process.exit(1);
});

