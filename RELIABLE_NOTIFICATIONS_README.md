# Reliable Notifications System

## Overview

This system implements exactly-once notification delivery using the **Outbox Pattern** with persistent state machine and worker-based processing.

## Features

✅ **Exactly-once delivery** - Prevents duplicate notifications via unique constraints  
✅ **Atomic state transitions** - Prevents fake selling loops via compare-and-set  
✅ **Retry with exponential backoff** - Handles Telegram API failures gracefully  
✅ **Worker-based processing** - Decouples notification sending from trading logic  
✅ **Feature flag controlled** - Safe rollout with instant rollback capability  

## Environment Variables

### Required
```bash
RELIABLE_NOTIFICATIONS=true  # Enable the new system (default: false)
```

### Optional Configuration  
```bash
NOTIFY_MAX_ATTEMPTS=3        # Max retry attempts (default: 3)
NOTIFY_TIMEOUT_MS=10000      # Timeout per send attempt (default: 10s)
NOTIFY_BACKOFF_MS_BASE=1000  # Base backoff delay (default: 1s)
NOTIFY_POLL_INTERVAL_MS=5000 # Worker poll interval (default: 5s)
```

## Database Tables

### `trade_states` - Trade Lifecycle State Machine
- **States**: `INIT` → `BUY_PENDING` → `BOUGHT` → `NOTIFIED` → `SELL_PENDING` → `SOLD` → `SETTLED`
- **Purpose**: Atomic state transitions prevent race conditions

### `notification_outbox` - Persistent Notification Queue  
- **Purpose**: Exactly-once delivery with retry logic
- **Statuses**: `queued` → `sending` → `sent` / `failed`

## Architecture

```
Trading Logic → Outbox Queue → Background Worker → Telegram API
     ↓              ↓               ↓                ↓
  State Machine  Unique Constraint  Atomic Claiming  Retry Logic
```

## Rollout Steps

### 1. Enable Feature Flag
```bash
echo "RELIABLE_NOTIFICATIONS=true" >> .env
```

### 2. Restart Application
```bash
npm run build && npm start
```

### 3. Verify Logs
```
✅ Reliable notifications enabled
📋 Notification worker initialized
🚀 Starting notification worker...
```

## Rollback (Emergency)

### One-Line Revert
```bash
sed -i 's/RELIABLE_NOTIFICATIONS=true/RELIABLE_NOTIFICATIONS=false/' .env && pkill -f "node dist/index.js" && npm start
```

### Or Manual
1. Set `RELIABLE_NOTIFICATIONS=false` in `.env`
2. Restart application
3. System reverts to direct Telegram calls

## Monitoring

### Queue Statistics
```bash
# Check notification queue status
sqlite3 trades.db "SELECT status, COUNT(*) FROM notification_outbox GROUP BY status;"
```

### Health Check Endpoints
- **Queue depth**: Check `notification_outbox` table
- **Worker status**: Look for worker logs in console
- **Failed notifications**: `SELECT * FROM notification_outbox WHERE status='failed';`

## Manual Operations

### Clear Dead Letter Queue (DLQ)
```sql
-- Remove permanently failed notifications
DELETE FROM notification_outbox WHERE status = 'failed';
```

### Re-enqueue Single Event
```sql
-- Reset failed notification for retry
UPDATE notification_outbox 
SET status = 'queued', attempts = 0, next_attempt_at = strftime('%s', 'now')
WHERE event_id = 'YOUR_EVENT_ID';
```

### Force Process Queue
```sql
-- Make all queued items available immediately
UPDATE notification_outbox 
SET next_attempt_at = strftime('%s', 'now') 
WHERE status = 'queued';
```

## Troubleshooting

### Duplicate Notifications
- **Cause**: Feature flag disabled or worker not running
- **Fix**: Enable `RELIABLE_NOTIFICATIONS=true` and restart

### Missing Notifications  
- **Check**: `SELECT * FROM notification_outbox WHERE status = 'failed';`
- **Fix**: Re-enqueue failed notifications (see manual operations)

### High Queue Depth
- **Check**: Worker logs for errors
- **Fix**: Increase `NOTIFY_MAX_ATTEMPTS` or check Telegram API status

## Testing

```bash
npm test  # Run reliability test suite
```

Tests verify:
- Duplicate prevention via unique constraints
- Atomic worker claiming prevents race conditions  
- Exponential backoff retry logic
- State machine prevents fake selling loops

## Migration Path

The system is **backward compatible**:
- Old direct calls still work when feature flag is disabled
- New outbox system activates only when enabled
- Database tables are created automatically
- No breaking changes to existing functionality

