/**
 * Notification Outbox Model
 * Persistent queue for exactly-once notification delivery
 */

export type OutboxStatus = 'queued' | 'sending' | 'sent' | 'failed';

export interface OutboxEntry {
  id?: number;
  event_id: string; // Format: txSig|eventType|timestamp  
  trade_id: string;
  payload: string; // JSON notification payload
  attempts: number;
  max_attempts: number;
  status: OutboxStatus;
  sent_message_id?: string;
  last_error?: string;
  next_attempt_at?: number;
  created_at?: number;
  updated_at?: number;
}

export interface NotificationPayload {
  type: 'buy' | 'sell';
  token: string;
  amount: number;
  price: number;
  usdcAmount: number;
  txSignature: string;
  pnl?: number;
  reason?: string;
}

export class OutboxModel {
  constructor(private db: any) {}

  /**
   * Enqueue notification with unique constraint enforcement
   * Returns true if enqueued, false if duplicate event_id
   */
  async enqueueNotification(entry: Omit<OutboxEntry, 'id' | 'attempts' | 'status' | 'created_at' | 'updated_at'>): Promise<boolean> {
    try {
      const stmt = this.db.prepare(`
        INSERT INTO notification_outbox (event_id, trade_id, payload, max_attempts, next_attempt_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      stmt.run(
        entry.event_id,
        entry.trade_id,
        entry.payload,
        entry.max_attempts || 3,
        entry.next_attempt_at || Date.now()
      );
      
      return true;
    } catch (error: any) {
      if (error.message?.includes('UNIQUE constraint failed')) {
        console.log(`⚠️ Duplicate notification prevented: ${entry.event_id}`);
        return false;
      }
      throw error;
    }
  }

  /**
   * Atomically claim next queued notification for processing
   * Uses SELECT FOR UPDATE equivalent with immediate transaction
   */
  async claimNextNotification(): Promise<OutboxEntry | null> {
    try {
      // Use immediate transaction to prevent race conditions
      const transaction = this.db.transaction(() => {
        // Find and claim in single atomic operation
        const stmt = this.db.prepare(`
          UPDATE notification_outbox 
          SET status = 'sending', attempts = attempts + 1, updated_at = strftime('%s', 'now')
          WHERE id = (
            SELECT id FROM notification_outbox 
            WHERE status = 'queued' AND next_attempt_at <= ?
            ORDER BY created_at ASC
            LIMIT 1
          )
          RETURNING *
        `);
        
        const result = stmt.get(Date.now());
        return result || null;
      });

      return transaction();
    } catch (error) {
      console.error('❌ Error claiming notification:', error);
      return null;
    }
  }

  /**
   * Mark notification as sent
   */
  async markSent(id: number, sentMessageId: string): Promise<void> {
    const stmt = this.db.prepare(`
      UPDATE notification_outbox 
      SET status = 'sent', sent_message_id = ?, updated_at = strftime('%s', 'now')
      WHERE id = ?
    `);
    stmt.run(sentMessageId, id);
  }

  /**
   * Mark notification as failed with exponential backoff
   */
  async markFailed(id: number, error: string, attempts: number, maxAttempts: number): Promise<void> {
    const nextAttemptAt = attempts >= maxAttempts 
      ? null // No more attempts
      : Date.now() + Math.min(1000 * Math.pow(2, attempts), 30000); // Exponential backoff, max 30s

    const status = attempts >= maxAttempts ? 'failed' : 'queued';

    const stmt = this.db.prepare(`
      UPDATE notification_outbox 
      SET status = ?, last_error = ?, next_attempt_at = ?, updated_at = strftime('%s', 'now')
      WHERE id = ?
    `);
    stmt.run(status, error, nextAttemptAt, id);
    
    console.log(`📝 Marked notification ${id} as ${status} (attempts: ${attempts}/${maxAttempts}, next: ${nextAttemptAt})`);
  }

  /**
   * Get notification by event_id
   */
  async getByEventId(eventId: string): Promise<OutboxEntry | null> {
    const stmt = this.db.prepare('SELECT * FROM notification_outbox WHERE event_id = ?');
    return stmt.get(eventId) || null;
  }

  /**
   * Generate deterministic event_id
   */
  static generateEventId(txSig: string, eventType: 'buy' | 'sell', timestamp?: number): string {
    const ts = timestamp || Date.now();
    // Add bucket to prevent sub-second duplicates
    const bucket = Math.floor(ts / 1000) * 1000;
    return `${txSig}|${eventType}|${bucket}`;
  }

  /**
   * Get queue stats for monitoring
   */
  async getQueueStats(): Promise<{ queued: number; sending: number; sent: number; failed: number }> {
    const stmt = this.db.prepare(`
      SELECT status, COUNT(*) as count 
      FROM notification_outbox 
      GROUP BY status
    `);
    
    const results = stmt.all();
    const stats = { queued: 0, sending: 0, sent: 0, failed: 0 };
    
    results.forEach((row: any) => {
      stats[row.status as keyof typeof stats] = row.count;
    });
    
    return stats;
  }
}
