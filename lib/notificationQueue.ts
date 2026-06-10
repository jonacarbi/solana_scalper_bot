/**
 * Notification Queue - Outbox Pattern Implementation
 * Enforces exactly-once notification delivery
 */

import { OutboxModel, NotificationPayload } from '../models/outbox.js';

let outboxModel: OutboxModel | null = null;

/**
 * Initialize the notification queue with database connection
 */
export function initializeNotificationQueue(db: any): void {
  outboxModel = new OutboxModel(db);
  console.log('✅ Notification queue initialized');
}

/**
 * Enqueue notification - ONLY inserts into outbox (no direct sends)
 * This replaces direct telegramNotifier.notifyBuy/Sell calls
 */
export async function enqueueNotification(params: {
  event_id: string;
  trade_id: string;
  payload: NotificationPayload;
}): Promise<boolean> {
  if (!outboxModel) {
    console.warn('⚠️ Notification queue not initialized, skipping notification');
    return false;
  }

  try {
    const success = await outboxModel.enqueueNotification({
      event_id: params.event_id,
      trade_id: params.trade_id,
      payload: JSON.stringify(params.payload),
      max_attempts: 3,
      next_attempt_at: Date.now()
    });

    if (success) {
      console.log(`📤 Notification queued: ${params.event_id}`);
    } else {
      console.log(`⚠️ Duplicate notification prevented: ${params.event_id}`);
    }

    return success;
  } catch (error) {
    console.error('❌ Failed to enqueue notification:', error instanceof Error ? error.message : String(error));
    return false;
  }
}

/**
 * Get queue statistics for monitoring
 */
export async function getQueueStats() {
  if (!outboxModel) {
    return { queued: 0, sending: 0, sent: 0, failed: 0 };
  }
  return await outboxModel.getQueueStats();
}

