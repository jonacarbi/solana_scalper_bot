#!/bin/bash

echo "🔧 Quick Build Test for RELIABLE_NOTIFICATIONS"
echo "=============================================="

# Build the project
echo "📦 Building..."
npm run build

if [ $? -eq 0 ]; then
    echo ""
    echo "🔍 Checking for reliable notification modules..."
    
    # Check if the modules were built
    if [ -f "dist/models/trade.js" ] && [ -f "dist/models/outbox.js" ] && [ -f "dist/lib/notificationQueue.js" ] && [ -f "dist/workers/notificationWorker.js" ]; then
        echo "✅ SUCCESS: All reliable notification modules built!"
        echo ""
        echo "📋 To enable reliable notifications:"
        echo "1. Add this to your .env file:"
        echo "   RELIABLE_NOTIFICATIONS=true"
        echo ""
        echo "2. Restart your bot and look for:"
        echo "   '✅ Reliable notification worker started'"
    else
        echo "❌ FAILED: Some modules missing:"
        [ ! -f "dist/models/trade.js" ] && echo "   - dist/models/trade.js"
        [ ! -f "dist/models/outbox.js" ] && echo "   - dist/models/outbox.js" 
        [ ! -f "dist/lib/notificationQueue.js" ] && echo "   - dist/lib/notificationQueue.js"
        [ ! -f "dist/workers/notificationWorker.js" ] && echo "   - dist/workers/notificationWorker.js"
    fi
else
    echo "❌ Build failed"
fi

