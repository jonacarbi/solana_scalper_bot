-- Trade Lifecycle State Machine Migration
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