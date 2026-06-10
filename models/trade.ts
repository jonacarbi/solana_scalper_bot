/**
 * Trade State Machine Model
 * States: INIT → BUY_PENDING → BOUGHT → NOTIFIED → SELL_PENDING → SOLD → SETTLED
 */

export type TradeState = 'INIT' | 'BUY_PENDING' | 'BOUGHT' | 'NOTIFIED' | 'SELL_PENDING' | 'SOLD' | 'SETTLED';

export interface Trade {
  id?: number;
  trade_id: string; // Format: txSig|mint|timestamp
  mint: string;
  state: TradeState;
  buy_sig?: string;
  sell_sig?: string;
  buy_price?: number;
  sell_price?: number;
  qty?: number;
  entry_time?: number;
  exit_time?: number;
  metadata?: string; // JSON
  created_at?: number;
  updated_at?: number;
}

export class TradeModel {
  constructor(private db: any) {}

  /**
   * Atomic state transition with compare-and-set
   * Returns true if transition succeeded, false if current state doesn't match
   */
  async transitionState(tradeId: string, fromState: TradeState, toState: TradeState, updates: Partial<Trade> = {}): Promise<boolean> {
    const stmt = this.db.prepare(`
      UPDATE trade_states 
      SET state = ?, updated_at = strftime('%s', 'now')
      ${updates.buy_sig ? ', buy_sig = ?' : ''}
      ${updates.sell_sig ? ', sell_sig = ?' : ''}
      ${updates.buy_price ? ', buy_price = ?' : ''}
      ${updates.sell_price ? ', sell_price = ?' : ''}
      ${updates.qty ? ', qty = ?' : ''}
      ${updates.entry_time ? ', entry_time = ?' : ''}
      ${updates.exit_time ? ', exit_time = ?' : ''}
      ${updates.metadata ? ', metadata = ?' : ''}
      WHERE trade_id = ? AND state = ?
    `);

    const params = [toState];
    if (updates.buy_sig) params.push(updates.buy_sig);
    if (updates.sell_sig) params.push(updates.sell_sig);
    if (updates.buy_price) params.push(updates.buy_price);
    if (updates.sell_price) params.push(updates.sell_price);
    if (updates.qty) params.push(updates.qty);
    if (updates.entry_time) params.push(updates.entry_time);
    if (updates.exit_time) params.push(updates.exit_time);
    if (updates.metadata) params.push(updates.metadata);
    params.push(tradeId, fromState);

    const result = stmt.run(...params);
    return result.changes > 0;
  }

  /**
   * Create new trade in INIT state
   */
  async createTrade(trade: Omit<Trade, 'id' | 'created_at' | 'updated_at'>): Promise<string> {
    const stmt = this.db.prepare(`
      INSERT INTO trade_states (trade_id, mint, state, buy_sig, sell_sig, buy_price, sell_price, qty, entry_time, exit_time, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      trade.trade_id,
      trade.mint,
      trade.state,
      trade.buy_sig || null,
      trade.sell_sig || null,
      trade.buy_price || null,
      trade.sell_price || null,
      trade.qty || null,
      trade.entry_time || null,
      trade.exit_time || null,
      trade.metadata || null
    );
    
    return trade.trade_id;
  }

  /**
   * Get trade by trade_id
   */
  async getTrade(tradeId: string): Promise<Trade | null> {
    const stmt = this.db.prepare('SELECT * FROM trade_states WHERE trade_id = ?');
    return stmt.get(tradeId) || null;
  }

  /**
   * Get trades by mint and state
   */
  async getTradesByMintAndState(mint: string, state: TradeState): Promise<Trade[]> {
    const stmt = this.db.prepare('SELECT * FROM trade_states WHERE mint = ? AND state = ?');
    return stmt.all(mint, state);
  }

  /**
   * Generate deterministic trade_id
   */
  static generateTradeId(txSig: string, mint: string, timestamp?: number): string {
    const ts = timestamp || Date.now();
    return `${txSig}|${mint}|${ts}`;
  }
}

