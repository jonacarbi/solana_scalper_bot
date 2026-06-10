// COMPLETELY NON-BLOCKING DATABASE MODULE
// No imports that could block, no synchronous operations during import

let db: any = null;
let dbInitialized = false;
let dbInitializing = false;

export function getDb(): any {
  return db;
}

// Async-only database initialization - never blocks
async function initDB() {
  if (dbInitialized || dbInitializing) return;
  
  dbInitializing = true;
  console.log('📥 Initializing SQLite database asynchronously...');
  
  try {
    // Dynamic import to avoid blocking
    const Database = (await import('better-sqlite3')).default;
    db = new Database('trades.db');
    db.exec(`
CREATE TABLE IF NOT EXISTS trades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER,
  mint TEXT,
  side TEXT,
  qty REAL,
  price_usd REAL,
  usdc_value REAL,
  sig TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS positions (
  mint TEXT PRIMARY KEY,
  buy_sig TEXT,
  buy_price REAL,
  peak_price REAL,
  qty REAL,
  opened_at INTEGER
);

`);

    // Apply new migration for reliable notifications
    console.log('📥 Applying reliable notifications migration...');
    const migrationSql = `
-- Trade Lifecycle State Machine
-- States: INIT → BUY_PENDING → BOUGHT → NOTIFIED → SELL_PENDING → SOLD → SETTLED
CREATE TABLE IF NOT EXISTS trade_states (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trade_id TEXT NOT NULL UNIQUE, -- Format: txSig|mint|timestamp
    mint TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('INIT', 'BUY_PENDING', 'BOUGHT', 'NOTIFIED', 'SELL_PENDING', 'SOLD', 'SETTLED')),
    buy_sig TEXT,
    sell_sig TEXT,
    buy_price REAL,
    sell_price REAL,
    qty REAL,
    entry_time INTEGER,
    exit_time INTEGER,
    metadata TEXT, -- JSON for additional data
    created_at INTEGER DEFAULT (strftime('%s', 'now')),
    updated_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- Notification Outbox Queue
CREATE TABLE IF NOT EXISTS notification_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL UNIQUE, -- Format: txSig|eventType|timestamp
    trade_id TEXT NOT NULL,
    payload TEXT NOT NULL, -- JSON notification payload
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 3,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
    sent_message_id TEXT, -- Telegram message ID when sent
    last_error TEXT,
    next_attempt_at INTEGER, -- For exponential backoff
    created_at INTEGER DEFAULT (strftime('%s', 'now')),
    updated_at INTEGER DEFAULT (strftime('%s', 'now'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_trade_states_mint ON trade_states(mint);
CREATE INDEX IF NOT EXISTS idx_trade_states_state ON trade_states(state);
CREATE INDEX IF NOT EXISTS idx_trade_states_trade_id ON trade_states(trade_id);

CREATE INDEX IF NOT EXISTS idx_notification_outbox_status ON notification_outbox(status);
CREATE INDEX IF NOT EXISTS idx_notification_outbox_trade_id ON notification_outbox(trade_id);
CREATE INDEX IF NOT EXISTS idx_notification_outbox_next_attempt ON notification_outbox(next_attempt_at);

-- Trigger to update updated_at timestamp
CREATE TRIGGER IF NOT EXISTS update_trade_states_timestamp 
    AFTER UPDATE ON trade_states
    FOR EACH ROW
BEGIN
    UPDATE trade_states SET updated_at = strftime('%s', 'now') WHERE id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS update_notification_outbox_timestamp 
    AFTER UPDATE ON notification_outbox
    FOR EACH ROW
BEGIN
    UPDATE notification_outbox SET updated_at = strftime('%s', 'now') WHERE id = NEW.id;
END;
`;

    db.exec(migrationSql);
    
    // Add peak_price column if it doesn't exist (for existing databases)
    try {
      db.exec(`ALTER TABLE positions ADD COLUMN peak_price REAL DEFAULT 0;`);
      console.log('✅ Added peak_price column to existing database');
    } catch (error: any) {
      if (error.message?.includes('duplicate column name')) {
        console.log('✅ peak_price column already exists');
      } else {
        console.warn('⚠️ Column addition warning:', error.message);
      }
    }
    
    // Initialize peak_price with buy_price for existing records
    try {
      db.exec(`UPDATE positions SET peak_price = buy_price WHERE peak_price IS NULL OR peak_price = 0;`);
    } catch (error) {
      console.warn('⚠️ Peak price update warning:', error);
    }
    
    console.log('✅ Database initialized successfully');
    dbInitialized = true;
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    // Create a dummy in-memory database to prevent crashes
    try {
      const Database = (await import('better-sqlite3')).default;
      db = new Database(':memory:');
      dbInitialized = true;
    } catch (e) {
      console.error('❌ Even memory database failed:', e);
      db = null;
    }
  } finally {
    dbInitializing = false;
  }
}

function getDB() {
  if (!dbInitialized && !dbInitializing) {
    // Start initialization but don't wait for it
    initDB().catch(console.error);
  }
  return db;
}

export function logTrade(params: {
  ts: number; mint: string; side: 'BUY'|'SELL'; qty: number; priceUsd: number; usdcValue: number; sig: string; note?: string;
}) {
  const database = getDB();
  if (!database || !dbInitialized) {
    console.warn(`⚠️ Database not ready for logTrade, skipping...`);
    return;
  }
  
  try {
    const stmt = database.prepare(`INSERT INTO trades (ts, mint, side, qty, price_usd, usdc_value, sig, note) VALUES (?,?,?,?,?,?,?,?)`);
    stmt.run(params.ts, params.mint, params.side, params.qty, params.priceUsd, params.usdcValue, params.sig, params.note||null);
  } catch (error) {
    console.warn(`⚠️ Database operation failed for logTrade:`, error instanceof Error ? error.message : String(error));
  }
}

export function upsertPosition(mint: string, buy_sig: string, buy_price: number, qty: number, opened_at: number) {
  const database = getDB();
  if (!database || !dbInitialized) {
    console.warn(`⚠️ Database not ready for upsertPosition, skipping...`);
    return;
  }
  
  try {
    const stmt = database.prepare(`REPLACE INTO positions (mint, buy_sig, buy_price, peak_price, qty, opened_at) VALUES (?,?,?,?,?,?)`);
    stmt.run(mint, buy_sig, buy_price, buy_price, qty, opened_at); // Initialize peak_price with buy_price
  } catch (error) {
    console.warn(`⚠️ Database operation failed for upsertPosition:`, error instanceof Error ? error.message : String(error));
  }
}

export function getPosition(mint: string) {
  const database = getDB();
  if (!database || !dbInitialized) {
    return undefined; // Return undefined if database not ready - no warning to reduce spam
  }
  
  try {
    const stmt = database.prepare(`SELECT * FROM positions WHERE mint=?`);
    return stmt.get(mint) as { mint: string, buy_sig: string, buy_price: number, peak_price: number, qty: number, opened_at: number } | undefined;
  } catch (error) {
    console.warn(`⚠️ Database operation failed for getPosition(${mint}):`, error instanceof Error ? error.message : String(error));
    return undefined;
  }
}

export function closePosition(mint: string) {
  const database = getDB();
  if (!database || !dbInitialized) {
    console.warn(`⚠️ Database not ready for closePosition, skipping...`);
    return;
  }
  
  try {
    const stmt = database.prepare(`DELETE FROM positions WHERE mint=?`);
    stmt.run(mint);
  } catch (error) {
    console.warn(`⚠️ Database operation failed for closePosition:`, error instanceof Error ? error.message : String(error));
  }
}

export function updatePeakPrice(mint: string, newPeakPrice: number) {
  const database = getDB();
  if (!database || !dbInitialized) {
    return; // Skip silently for peak price updates
  }
  
  try {
    const stmt = database.prepare(`UPDATE positions SET peak_price = ? WHERE mint = ? AND peak_price < ?`);
    stmt.run(newPeakPrice, mint, newPeakPrice);
  } catch (error) {
    console.warn(`⚠️ Database operation failed for updatePeakPrice:`, error instanceof Error ? error.message : String(error));
  }
}

// Non-blocking database initialization that can be called asynchronously
export async function initializeDatabase(): Promise<void> {
  console.log('🚀 Starting background database initialization...');
  await initDB();
  console.log('✅ Database initialization complete');
}


