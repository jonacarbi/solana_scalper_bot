// Emergency notification test script
import fetch from 'node-fetch';
const [ , , msg ] = process.argv;
const token = process.env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_TOKEN;
const chat = process.env.TELEGRAM_CHAT_ID;

if (!token || !chat) { 
  console.error('MISSING ENV'); 
  process.exit(2); 
}

(async ()=>{
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method:'POST',
      headers: {'content-type':'application/json'},
      body: JSON.stringify({chat_id: chat, text: msg||'test'})
    });
    const body = await res.text();
    console.log('HTTP', res.status);
    console.log(body);
  } catch(e){
    console.error('ERR', e.stack||e);
  }
})();
