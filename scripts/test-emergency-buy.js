// Test emergency buy notification
import fetch from 'node-fetch';

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) {
  console.error('Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID before running this test.');
  process.exit(2);
}

async function testEmergencyBuyNotification() {
  try {
    const message = `🚨 EMERGENCY BUY TEST
💰 Token: TESTTOK
📊 Amount: 1000.123 tokens  
💵 Price: $0.001234
💸 USDC Spent: $1.23
🔗 TX: 5J7XjJQQf2zYxX3Jx8dHmm3cFgE4uNk9vL2pP6qR1tS8...
⏰ ${new Date().toISOString()}`;

    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        parse_mode: 'HTML'
      })
    });

    const result = await response.json();
    console.log('HTTP Status:', response.status);
    console.log('Response:', JSON.stringify(result, null, 2));
    
    if (result.ok) {
      console.log('✅ EMERGENCY BUY NOTIFICATION TEST SUCCESSFUL');
      console.log('📱 Message ID:', result.result.message_id);
    } else {
      console.error('❌ EMERGENCY BUY NOTIFICATION TEST FAILED');
    }
  } catch (error) {
    console.error('❌ ERROR:', error.message);
  }
}

testEmergencyBuyNotification();
