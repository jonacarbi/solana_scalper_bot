# Emergency Rollback Guide

## One-Line Revert Command
```bash
sed -i 's/RELIABLE_NOTIFICATIONS=true/RELIABLE_NOTIFICATIONS=false/' .env && pkill -f "node dist/index.js" && npm start
```

## Manual Rollback Steps

### 1. Disable Feature Flag
```bash
echo "RELIABLE_NOTIFICATIONS=false" >> .env
```

### 2. Restart Application  
```bash
pkill -f "node dist/index.js"
npm start
```

### 3. Verify Rollback
Look for this log message:
```
⚠️ Reliable notifications disabled (set RELIABLE_NOTIFICATIONS=true to enable)
```

## Environment Variables

### Enable New System
```bash
RELIABLE_NOTIFICATIONS=true    # Enable outbox pattern + worker
NOTIFY_MAX_ATTEMPTS=3         # Optional: max retry attempts  
NOTIFY_TIMEOUT_MS=10000       # Optional: timeout per send
NOTIFY_BACKOFF_MS_BASE=1000   # Optional: base backoff delay
```

### Disable (Rollback)
```bash
RELIABLE_NOTIFICATIONS=false   # Use direct Telegram calls (original behavior)
```

## Manual Operations

### Clear Dead Letter Queue
```sql
DELETE FROM notification_outbox WHERE status = 'failed';
```

### Re-enqueue Failed Notification
```sql
UPDATE notification_outbox 
SET status = 'queued', attempts = 0, next_attempt_at = strftime('%s', 'now')
WHERE event_id = 'YOUR_EVENT_ID';
```

### Check Queue Status
```sql
SELECT status, COUNT(*) FROM notification_outbox GROUP BY status;
```

## Health Checks

### Queue Depth
```bash
sqlite3 trades.db "SELECT COUNT(*) FROM notification_outbox WHERE status = 'queued';"
```

### Failed Notifications  
```bash
sqlite3 trades.db "SELECT * FROM notification_outbox WHERE status = 'failed';"
```

### Worker Status
Check logs for:
```
✅ Reliable notification worker started
📤 Processing notification: [event_id]
```

