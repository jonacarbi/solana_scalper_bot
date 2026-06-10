/**
 * Trade State Machine Helper
 * Provides atomic state transitions and notification enqueueing
 */

import { TradeModel, TradeState } from '../models/trade.js';
import { OutboxModel, NotificationPayload } from '../models/outbox.js';

export class TradeStateMachine {
  constructor(
    private tradeModel: TradeModel,
    private outboxModel: OutboxModel
  ) {}

  /**
   * Atomic transition with side effects (notification enqueueing)
   * RISK: This is the core method that prevents race conditions and duplicate notifications
   */
  async transitionTrade(
    tradeId: string, 
    fromState: TradeState, 
    toState: TradeState, 
    updates: any = {},
    notificationPayload?: NotificationPayload
  ): Promise<{ success: boolean; reason?: string }> {
    
    // CRITICAL: Atomic state transition first
    const transitionSuccess = await this.tradeModel.transitionState(tradeId, fromState, toState, updates);
    
    if (!transitionSuccess) {
      return { 
        success: false, 
        reason: `Trade ${tradeId} not in expected state ${fromState} for transition to ${toState}` 
      };
    }

    // CRITICAL: Only enqueue notification AFTER successful state transition
    if (notificationPayload && toState === 'BOUGHT') {
      const eventId = OutboxModel.generateEventId(
        notificationPayload.txSignature, 
        'buy',
        Date.now()
      );
      
      const enqueued = await this.outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(notificationPayload),
        max_attempts: 3,
        next_attempt_at: Date.now()
      });

      if (!enqueued) {
        console.log(`⚠️ Notification already exists for ${eventId}`);
      }
    }

    if (notificationPayload && toState === 'SOLD') {
      const eventId = OutboxModel.generateEventId(
        notificationPayload.txSignature, 
        'sell',
        Date.now()
      );
      
      const enqueued = await this.outboxModel.enqueueNotification({
        event_id: eventId,
        trade_id: tradeId,
        payload: JSON.stringify(notificationPayload),
        max_attempts: 3,
        next_attempt_at: Date.now()
      });

      if (!enqueued) {
        console.log(`⚠️ Notification already exists for ${eventId}`);
      }
    }

    console.log(`✅ Trade ${tradeId}: ${fromState} → ${toState}`);
    return { success: true };
  }

  /**
   * Helper: Create new trade and transition to BUY_PENDING
   */
  async initiateBuy(mint: string, txSig: string, price: number, qty: number): Promise<string> {
    const tradeId = TradeModel.generateTradeId(txSig, mint);
    
    // Create trade in INIT state
    await this.tradeModel.createTrade({
      trade_id: tradeId,
      mint,
      state: 'INIT',
      buy_sig: txSig,
      buy_price: price,
      qty,
      entry_time: Date.now()
    });

    // Transition to BUY_PENDING
    await this.transitionTrade(tradeId, 'INIT', 'BUY_PENDING');
    
    return tradeId;
  }

  /**
   * Helper: Mark buy as completed and enqueue notification
   */
  async completeBuy(tradeId: string, notificationPayload: NotificationPayload): Promise<boolean> {
    const result = await this.transitionTrade(
      tradeId, 
      'BUY_PENDING', 
      'BOUGHT', 
      {},
      notificationPayload
    );
    return result.success;
  }

  /**
   * Helper: Initiate sell (prevents duplicate sells)
   */
  async initiateSell(tradeId: string): Promise<boolean> {
    const result = await this.transitionTrade(tradeId, 'BOUGHT', 'SELL_PENDING');
    return result.success;
  }

  /**
   * Helper: Complete sell and enqueue notification
   */
  async completeSell(tradeId: string, sellSig: string, sellPrice: number, notificationPayload: NotificationPayload): Promise<boolean> {
    const result = await this.transitionTrade(
      tradeId, 
      'SELL_PENDING', 
      'SOLD',
      {
        sell_sig: sellSig,
        sell_price: sellPrice,
        exit_time: Date.now()
      },
      notificationPayload
    );
    return result.success;
  }
}

