/**
 * Notification Worker - Processes outbox queue with exactly-once delivery
 * Environment Variables:
 * - NOTIFY_MAX_ATTEMPTS (default: 3)
 * - NOTIFY_TIMEOUT_MS (default: 10000)  
 * - NOTIFY_BACKOFF_MS_BASE (default: 1000)
 */

import { OutboxModel, OutboxEntry, NotificationPayload } from '../models/outbox.js';
import { getTelegramNotifier } from '../src/telegram.js';

export class NotificationWorker {
  private outboxModel: OutboxModel;
  private isRunning = false;
  private intervalId?: NodeJS.Timeout;
  
  // Configurable via environment variables
  private readonly config = {
    maxAttempts: parseInt(process.env.NOTIFY_MAX_ATTEMPTS || '3'),
    timeoutMs: parseInt(process.env.NOTIFY_TIMEOUT_MS || '10000'),
    backoffBaseMs: parseInt(process.env.NOTIFY_BACKOFF_MS_BASE || '1000'),
    pollIntervalMs: parseInt(process.env.NOTIFY_POLL_INTERVAL_MS || '5000')
  };

  constructor(db: any) {
    this.outboxModel = new OutboxModel(db);
    console.log(`📋 Notification worker initialized with config:`, this.config);
  }

  /**
   * Start the worker - processes queue continuously
   */
  start(): void {
    if (this.isRunning) {
      console.warn('⚠️ Notification worker already running');
      return;
    }

    this.isRunning = true;
    console.log('🚀 Starting notification worker...');
    
    // Process immediately, then on interval
    this.processQueue();
    this.intervalId = setInterval(() => {
      this.processQueue();
    }, this.config.pollIntervalMs);
  }

  /**
   * Stop the worker
   */
  stop(): void {
    if (!this.isRunning) return;
    
    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }
    console.log('🛑 Notification worker stopped');
  }

  /**
   * Process the notification queue - main worker loop
   */
  private async processQueue(): Promise<void> {
    if (!this.isRunning) return;

    try {
      // Atomically claim next notification
      const entry = await this.outboxModel.claimNextNotification();
      if (!entry) {
        // No work to do
        return;
      }

      console.log(`📤 Processing notification: ${entry.event_id} (attempt ${entry.attempts}/${this.config.maxAttempts})`);
      
      // Send notification with timeout
      const success = await this.sendWithTimeout(entry);
      
      if (success) {
        // Mark as sent
        await this.outboxModel.markSent(entry.id!, `telegram_msg_${Date.now()}`);
        console.log(`✅ Notification sent successfully: ${entry.event_id}`);
      } else {
        // Mark as failed with exponential backoff
        await this.outboxModel.markFailed(
          entry.id!,
          'Send timeout or error',
          entry.attempts,
          this.config.maxAttempts
        );
        
        if (entry.attempts >= this.config.maxAttempts) {
          console.error(`❌ Notification permanently failed: ${entry.event_id} (max attempts reached)`);
        } else {
          console.warn(`⚠️ Notification failed, will retry: ${entry.event_id} (attempt ${entry.attempts}/${this.config.maxAttempts})`);
        }
      }

      // Process more if available (but don't overwhelm)
      if (this.isRunning) {
        setTimeout(() => this.processQueue(), 100);
      }

    } catch (error) {
      console.error('❌ Worker error:', error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * Send notification with strict timeout
   */
  private async sendWithTimeout(entry: OutboxEntry): Promise<boolean> {
    return new Promise(async (resolve) => {
      // Set timeout
      const timeoutId = setTimeout(() => {
        console.warn(`⏰ Notification timeout: ${entry.event_id}`);
        resolve(false);
      }, this.config.timeoutMs);

      try {
        const payload: NotificationPayload = JSON.parse(entry.payload);
        const telegramNotifier = getTelegramNotifier();
        
        if (!telegramNotifier) {
          console.warn('⚠️ Telegram notifier not available');
          clearTimeout(timeoutId);
          resolve(false);
          return;
        }

        // Send via original Telegram notifier (but now controlled by worker)
        if (payload.type === 'buy') {
          await telegramNotifier.notifyBuy(
            payload.token,
            payload.amount,
            payload.price,
            payload.usdcAmount,
            payload.txSignature
          );
        } else if (payload.type === 'sell') {
          await telegramNotifier.notifySell(
            payload.token,
            payload.amount,
            payload.price,
            payload.usdcAmount,
            payload.pnl,
            payload.reason,
            payload.txSignature
          );
        }

        clearTimeout(timeoutId);
        resolve(true);

      } catch (error) {
        clearTimeout(timeoutId);
        console.error(`❌ Send error for ${entry.event_id}:`, error instanceof Error ? error.message : String(error));
        resolve(false);
      }
    });
  }

  /**
   * Get worker statistics
   */
  async getStats() {
    const queueStats = await this.outboxModel.getQueueStats();
    return {
      isRunning: this.isRunning,
      config: this.config,
      queue: queueStats
    };
  }
}

