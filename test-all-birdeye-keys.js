// Test all Birdeye API keys to find working ones
import fetch from 'node-fetch';
import 'dotenv/config';

async function testAllBirdeyeKeys() {
  const testMint = "So11111111111111111111111111111111111111112"; // SOL
  
  const apiKeys = [
    { name: "BIRDEYE_API_KEY", key: process.env.BIRDEYE_API_KEY },
    { name: "BIRDEYE_API_KEY_2", key: process.env.BIRDEYE_API_KEY_2 },
    { name: "BIRDEYE_API_KEY_3", key: process.env.BIRDEYE_API_KEY_3 },
    { name: "BIRDEYE_API_KEY_4", key: process.env.BIRDEYE_API_KEY_4 },
    { name: "BIRDEYE_API_KEY_5", key: process.env.BIRDEYE_API_KEY_5 }
  ].filter(item => item.key && item.key.length > 0);
  
  console.log(`🔍 Testing ${apiKeys.length} Birdeye API keys...`);
  
  const workingKeys = [];
  
  for (const apiKeyItem of apiKeys) {
    console.log(`\n🧪 Testing ${apiKeyItem.name}...`);
    
    const headers = { 'X-API-KEY': apiKeyItem.key };
    
    // Test multiple endpoints for each key
    const endpoints = [
      {
        name: "Price",
        url: `https://public-api.birdeye.so/defi/price?address=${testMint}`
      },
      {
        name: "Token Overview", 
        url: `https://public-api.birdeye.so/defi/token_overview?address=${testMint}`
      },
      {
        name: "Token Trades",
        url: `https://public-api.birdeye.so/defi/token_trades?address=${testMint}&offset=0&limit=5`
      }
    ];
    
    let keyWorking = false;
    
    for (const endpoint of endpoints) {
      try {
        console.log(`  📡 Testing ${endpoint.name}...`);
        const response = await fetch(endpoint.url, { headers });
        console.log(`  📊 ${endpoint.name}: ${response.status} ${response.statusText}`);
        
        if (response.ok) {
          const data = await response.json();
          console.log(`  ✅ ${endpoint.name} SUCCESS! Data keys:`, Object.keys(data));
          keyWorking = true;
          
          // Show sample data for first working endpoint
          if (data.data && !workingKeys.some(k => k.name === apiKeyItem.name)) {
            console.log(`  📄 Sample:`, JSON.stringify(data, null, 2).substring(0, 200) + '...');
          }
        } else {
          const error = await response.text();
          console.log(`  ❌ ${endpoint.name} failed:`, error.substring(0, 100));
        }
      } catch (error) {
        console.log(`  ❌ ${endpoint.name} network error:`, error.message);
      }
      
      // Small delay between endpoint tests
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    if (keyWorking) {
      workingKeys.push(apiKeyItem);
      console.log(`  🎉 ${apiKeyItem.name} is WORKING!`);
    } else {
      console.log(`  💀 ${apiKeyItem.name} is NOT WORKING`);
    }
    
    // Delay between keys to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  
  console.log(`\n📊 SUMMARY:`);
  console.log(`🔑 Total keys tested: ${apiKeys.length}`);
  console.log(`✅ Working keys: ${workingKeys.length}`);
  
  if (workingKeys.length > 0) {
    console.log(`\n🎯 WORKING KEYS:`);
    workingKeys.forEach(key => {
      console.log(`  ✅ ${key.name}`);
    });
    
    console.log(`\n💡 RECOMMENDATION: Use ${workingKeys[0].name} as primary API key`);
  } else {
    console.log(`\n❌ NO WORKING KEYS FOUND - may need to use DexScreener only`);
  }
  
  return workingKeys;
}

console.log('🧪 Testing all Birdeye API keys...\n');
const workingKeys = await testAllBirdeyeKeys();
console.log('\n✅ API key testing complete!');
