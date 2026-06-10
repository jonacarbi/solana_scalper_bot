/**
 * Integration Test: Exactly-Once Notification Delivery
 * Tests the complete outbox + worker system for duplicate prevention
 */

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TradeModel, Trade } from '../models/trade.js';
import { OutboxModel, NotificationPayload } from '../models/outbox.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Notifications Exactly-Once Delivery', () => {
  let db: any;
  let tradeModel: TradeModel;
  let outboxModel: OutboxModel;
  let testDbPath: string;

  beforeEach(async () => {
    // Create test database
    testDbPath = path.join(__dirname, `test_${Date.now()}.db`);
    db = new Database(testDbPath);
    
    // Apply migration
    const migration = fs.readFileSync(path.join(__dirname, '../migrations/20250103_create_trades_and_outbox.sql'), 'utf8');
    db.exec(migration);
    
    tradeModel = new TradeModel(db);
    outboxModel = new OutboxModel(db);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  test('should prevent duplicate notifications for same transaction signature', async () => {
    const txSig = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const timestamp = Date.now();
    
    // Create trade
    const tradeId = TradeModel.generateTradeId(txSig, mint, timestamp);
    await tradeModel.createTrade({
      trade_id: tradeId,
      mint,
      state: 'BOUGHT',
      buy_sig: txSig,
      buy_price: 0.5,
      qty: 100
    });

    // Simulate 5 concurrent buy notifications for same txSig
    const eventId = OutboxModel.generateEventId(txSig, 'buy', timestamp);
    const payload: NotificationPayload = {
      type: 'buy',
      token: 'TEST',
      amount: 100,
      price: 0.5,
      usdcAmount: 50,
      txSignature: txSig
    };

    const results = await Promise.allSettled([
      outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(payload),
        max_attempts: 3
      }),
      outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(payload),
        max_attempts: 3
      }),
      outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(payload),
        max_attempts: 3
      }),
      outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(payload),
        max_attempts: 3
      }),
      outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(payload),
        max_attempts: 3
      })
    ]);

    // Only one should succeed due to unique constraint
    const successCount = results.filter(r => r.status === 'fulfilled' && r.value === true).length;
    expect(successCount).toBe(1);

    // Verify only one entry in outbox
    const stats = await outboxModel.getQueueStats();
    expect(stats.queued).toBe(1);
    expect(stats.sending).toBe(0);
    expect(stats.sent).toBe(0);
    expect(stats.failed).toBe(0);
  });

  test('should handle worker claiming and processing notifications atomically', async () => {
    const txSig1 = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    const txSig2 = '3K8YkKRRg3aZyY4Ky9eLnn4dGhF5vOl0wM3qQ7rS2uT9';
    const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    
    // Create two notifications with different timestamps to ensure order
    const eventId1 = OutboxModel.generateEventId(txSig1, 'buy', Date.now());
    const eventId2 = OutboxModel.generateEventId(txSig2, 'buy', Date.now() + 1000);
    
    await outboxModel.enqueueNotification({
      event_id: eventId1,
      trade_id: TradeModel.generateTradeId(txSig1, mint),
      payload: JSON.stringify({ type: 'buy', txSignature: txSig1 }),
      max_attempts: 3,
      next_attempt_at: Date.now()
    });

    await outboxModel.enqueueNotification({
      event_id: eventId2,
      trade_id: TradeModel.generateTradeId(txSig2, mint),
      payload: JSON.stringify({ type: 'buy', txSignature: txSig2 }),
      max_attempts: 3,
      next_attempt_at: Date.now()
    });

    // First claim should get the first notification
    const claim1 = await outboxModel.claimNextNotification();
    expect(claim1).not.toBeNull();
    
    // Second claim should get the second notification
    const claim2 = await outboxModel.claimNextNotification();
    expect(claim2).not.toBeNull();
    
    // Third claim should get nothing
    const claim3 = await outboxModel.claimNextNotification();
    expect(claim3).toBeNull();

    // Verify both are now in 'sending' state
    const stats = await outboxModel.getQueueStats();
    expect(stats.queued).toBe(0);
    expect(stats.sending).toBe(2);
  });

  test('should handle notification failure with exponential backoff', async () => {
    const txSig = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    const eventId = OutboxModel.generateEventId(txSig, 'buy');
    
    await outboxModel.enqueueNotification({
      event_id: eventId,
      trade_id: TradeModel.generateTradeId(txSig, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
      payload: JSON.stringify({ type: 'buy', txSignature: txSig }),
      max_attempts: 3,
      next_attempt_at: Date.now() // Available immediately
    });

    // Claim and fail twice
    const entry1 = await outboxModel.claimNextNotification();
    expect(entry1).not.toBeNull();
    await outboxModel.markFailed(entry1!.id!, 'Telegram 500', 1, 3);

    // Second attempt should be available after backoff (but we'll force it)
    // Update next_attempt_at to now for testing
    const forceRetryStmt = db.prepare('UPDATE notification_outbox SET next_attempt_at = ? WHERE id = ?');
    forceRetryStmt.run(Date.now(), entry1!.id);

    const entry2 = await outboxModel.claimNextNotification();
    expect(entry2).not.toBeNull();
    await outboxModel.markFailed(entry2!.id!, 'Telegram 500', 2, 3);

    // Force third attempt
    forceRetryStmt.run(Date.now(), entry2!.id);
    const entry3 = await outboxModel.claimNextNotification();
    expect(entry3).not.toBeNull();
    await outboxModel.markFailed(entry3!.id!, 'Telegram 500', 3, 3);

    const stats = await outboxModel.getQueueStats();
    expect(stats.failed).toBe(1);
    expect(stats.queued).toBe(0);
  });

  test('should prevent fake selling loop with state machine', async () => {
    const txSig = '5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8';
    const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
    const tradeId = TradeModel.generateTradeId(txSig, mint);
    
    // Create trade in BOUGHT state
    await tradeModel.createTrade({
      trade_id: tradeId,
      mint,
      state: 'BOUGHT',
      buy_sig: txSig,
      qty: 100
    });

    // First sell attempt should succeed
    const sellSuccess1 = await tradeModel.transitionState(tradeId, 'BOUGHT', 'SELL_PENDING');
    expect(sellSuccess1).toBe(true);

    // Second sell attempt should fail (already in SELL_PENDING)
    const sellSuccess2 = await tradeModel.transitionState(tradeId, 'BOUGHT', 'SELL_PENDING');
    expect(sellSuccess2).toBe(false);

    // Verify state is SELL_PENDING
    const trade = await tradeModel.getTrade(tradeId);
    expect(trade?.state).toBe('SELL_PENDING');
  });
});
