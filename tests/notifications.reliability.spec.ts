/**
 * PHASE 2 — ISOLATED NOTIFICATION RELIABILITY TESTS
 * 
 * Purpose: Reproduce and verify notification failures identified in Phase 1
 * - Duplicate notifications
 * - Race conditions with async timers
 * - Lock mechanism effectiveness
 * - Timing issues with 9-second delays
 */

import { TelegramNotifier } from '../src/telegram.js';

// Mock Telegram API to capture sent messages without actual HTTP calls
class MockTelegramAPI {
  public sentMessages: Array<{ message: string; timestamp: number }> = [];
  public sendDelay: number = 100; // Simulate network delay
  
  async sendMessage(message: string): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, this.sendDelay));
    this.sentMessages.push({
      message,
      timestamp: Date.now()
    });
  }
  
  clear() {
    this.sentMessages = [];
  }
  
  getMessageCount(): number {
    return this.sentMessages.length;
  }
  
  getLastMessage(): string | null {
    return this.sentMessages.length > 0 ? 
      this.sentMessages[this.sentMessages.length - 1].message : null;
  }
}

// Test: Reproduce duplicate notification race condition
describe('Notification Reliability Tests', () => {
  let mockAPI: MockTelegramAPI;
  let notifier: TelegramNotifier;
  
  beforeEach(() => {
    mockAPI = new MockTelegramAPI();
    // Create notifier with mock API injected
    notifier = new TelegramNotifier('test-token', 'test-chat');
    // Replace sendMessage method with mock
    (notifier as any).sendMessage = mockAPI.sendMessage.bind(mockAPI);
  });
  
  afterEach(() => {
    mockAPI.clear();
  });
  
  test('Should prevent duplicate sell notifications for same token', async () => {
    const token = 'TESTTOKEN';
    const amount = 100;
    const price = 0.5;
    const usdcReceived = 50;
    
    console.log('🧪 TEST: Simulating rapid duplicate sell notifications...');
    
    // Simulate the race condition: Two rapid sell calls for same token
    const promise1 = notifier.notifySell(token, amount, price, usdcReceived);
    const promise2 = notifier.notifySell(token, amount, price, usdcReceived);
    
    // Both should complete without errors
    await Promise.all([promise1, promise2]);
    
    console.log(`📊 Messages sent: ${mockAPI.getMessageCount()}`);
    console.log(`📝 Last message: ${mockAPI.getLastMessage()}`);
    
    // EXPECTATION: Only ONE message should be sent due to internal locking
    expect(mockAPI.getMessageCount()).toBe(1);
  }, 15000); // 15s timeout to account for 9s delay
  
  test('Should prevent duplicate buy notifications for same token', async () => {
    const token = 'TESTTOKEN';
    const amount = 100;
    const price = 0.5;
    const usdcSpent = 50;
    
    console.log('🧪 TEST: Simulating rapid duplicate buy notifications...');
    
    // Simulate rapid buy calls for same token
    const promise1 = notifier.notifyBuy(token, amount, price, usdcSpent);
    const promise2 = notifier.notifyBuy(token, amount, price, usdcSpent);
    
    await Promise.all([promise1, promise2]);
    
    console.log(`📊 Messages sent: ${mockAPI.getMessageCount()}`);
    
    // EXPECTATION: Only ONE message should be sent due to internal locking
    expect(mockAPI.getMessageCount()).toBe(1);
  }, 15000);
  
  test('Should handle mixed buy/sell notifications without interference', async () => {
    const token = 'TESTTOKEN';
    
    console.log('🧪 TEST: Simulating mixed buy/sell notifications...');
    
    // Different operations should not interfere with each other
    const buyPromise = notifier.notifyBuy(token, 100, 0.5, 50);
    const sellPromise = notifier.notifySell(token, 100, 0.6, 60);
    
    await Promise.all([buyPromise, sellPromise]);
    
    console.log(`📊 Messages sent: ${mockAPI.getMessageCount()}`);
    
    // EXPECTATION: Both buy and sell should complete (2 messages total)
    expect(mockAPI.getMessageCount()).toBe(2);
  }, 20000);
});

// Export for manual testing
export { MockTelegramAPI };

