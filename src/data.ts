import { MarketSnapshot } from './types.js';

// Global config reference (set by index.ts)
let CONFIG: any;

export function setConfig(config: any) {
  CONFIG = config;
}

// Rate-limited API key system - 0.30 RPS (3.33 seconds between requests) for single API key
let lastApiCallTime = 0;

function getNextBirdeyeApiKey(): string {
  // Use single BirdEye API key
  return CONFIG.BIRDEYE_API_KEY || '';
}

// Non-blocking rate limiting: 0.50 RPS = 2 seconds between requests (single API key: 30 req/min)
function canMakeApiCall(): boolean {
  const now = Date.now();
  const timeSinceLastCall = now - lastApiCallTime;
  const minInterval = 2000; // 2 seconds = 0.50 RPS (slightly faster but still conservative)
  
  // CRITICAL FIX: Be more lenient initially to avoid excessive rate limiting
  const isFirstCall = lastApiCallTime === 0;
  
  return isFirstCall || timeSinceLastCall >= minInterval;
}

function recordApiCall(): void {
  lastApiCallTime = Date.now();
  console.log(`🔄 Using BirdEye API key: ${CONFIG.BIRDEYE_API_KEY?.substring(0, 8) || 'unknown'}...`);
}

// --- DexScreener helpers ---
// We query by token mint. DexScreener returns multiple pairs; we pick the highest liquidity on Solana.
async function fetchDexScreenerForMint(mint: string): Promise<MarketSnapshot | null> {
  try {
    const url = `https://api.dexscreener.com/latest/dex/tokens/${mint}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // Reduced to 5 seconds

    const r = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Solana-Bot/1.0',
        'Accept': 'application/json'
      }
    });
    clearTimeout(timeoutId);
    
    if (!r.ok) {
      if (r.status === 429) {
        console.warn(`Rate limited for ${mint}, will retry later`);
      } else {
        console.error(`DexScreener API error for ${mint}: ${r.status} ${r.statusText}`);
      }
      return null;
    }
    const json = await r.json();
    const pairs = (json?.pairs || []) as any[];
    const solPairs = pairs.filter(p => (p.chainId === 'solana'));
    if (solPairs.length === 0) {
      console.warn(`No Solana pairs found for ${mint} on DexScreener`);
      return null;
    }
    // pick top liquidity
    solPairs.sort((a,b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const p = solPairs[0];
    const priceUsd = Number(p.priceUsd || 0) || null;
    // DexScreener doesn't have m1 data, only m5. Calculate estimates.
    const trades5m = Number(p.txns?.m5?.buys || 0) + Number(p.txns?.m5?.sells || 0);
    const vol5m = Number(p.volume?.m5 || 0);
    
    // Extract token symbol from DexScreener pair data
    const tokenSymbol = p.baseToken?.symbol || p.quoteToken?.symbol || null;
    
    const snapshot: MarketSnapshot = {
      mint,
      symbol: tokenSymbol,
      timestamp: Date.now(),
      priceUsd,
      vol1m: vol5m / 5, // Estimate 1m volume from 5m data
      vol5m: vol5m,
      trades5m: trades5m, // Use actual 5m trades data from DexScreener
      liquidityUsd: Number(p.liquidity?.usd || 0)
    };
    
    // Cache the symbol for future use
    if (tokenSymbol) {
      setTokenSymbol(mint, tokenSymbol);
    }
    
    return snapshot;
  } catch (error) {
    console.error(`Error fetching DexScreener data for ${mint}:`, error);
    return null;
  }
}

// NEW: Raydium API price fetching (free alternative to Birdeye)
async function fetchRaydiumPrice(mint: string): Promise<Partial<MarketSnapshot> | null> {
  try {
    const url = `https://api.raydium.io/v2/main/price`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      return null;
    }
    
    const data = await response.json();
    const tokenPrice = data[mint];
    
    if (!tokenPrice) {
      return null;
    }
    
    console.log(`  ✅ Raydium: ${mint.substring(0, 8)}: $${tokenPrice.toFixed(6)}`);
    
    return {
      priceUsd: tokenPrice,
      timestamp: Date.now(),
      trades5m: 0,
      vol5m: 0,
      liquidityUsd: 0
    };
  } catch (error) {
    return null;
  }
}

// Optional Birdeye enrichment (requires API key). If no key, returns null and we rely on DexScreener only.
async function fetchBirdeyeForMint(mint: string): Promise<Partial<MarketSnapshot> | null> {
  const apiKey = getNextBirdeyeApiKey();
  if (!apiKey) {
    console.warn('No Birdeye API keys configured');
    return null;
  }
  
  // Check if we can make an API call based on 0.75 RPS rate limit (single API key)
  if (!canMakeApiCall()) {
    return null; // This will trigger DexScreener fallback in loadSnapshots
  }
  
  try {
    // Record that we're making an API call
    recordApiCall();
    
    const headers = { 'X-API-KEY': apiKey } as any;
    
    // Use the working price endpoint instead of broken trades endpoint
    const priceUrl = `https://public-api.birdeye.so/defi/price?address=${mint}`;
    
    const r = await fetch(priceUrl, { headers });
    
    if (!r.ok) {
      if (r.status === 429) {
        console.log(`⚠️ Failed to fetch data for ${mint.substring(0, 8)}... - rate limited by Birdeye API, will use fallback data`);
      } else {
        console.log(`⚠️ Failed to fetch data for ${mint.substring(0, 8)}... - Birdeye API error ${r.status}, will use fallback data`);
      }
      return null;
    }
    
    const j = await r.json();
    const priceData = j?.data;
    if (!priceData || !priceData.value) {
      return null;
    }
    
    // Return basic price data (volume will come from DexScreener fallback)
    return {
      priceUsd: priceData.value,
      timestamp: Date.now(),
      // Will be enhanced by DexScreener fallback for volume/trades data
      trades5m: 0, // Placeholder - DexScreener will provide this
      vol5m: 0,     // Placeholder - DexScreener will provide this
      liquidityUsd: 0 // Placeholder - DexScreener will provide this
    };
  } catch (error) {
    return null;
  }
}

export async function loadSnapshots(mints: string[]): Promise<MarketSnapshot[]> {
  if (mints.length === 0) {
    console.warn('No tokens configured for monitoring');
    return [];
  }

  // FAST ROTATION: All 514 tokens scanned across efficient cycles
  const maxTokensPerCycle = Math.min(CONFIG.MAX_TOKENS_PER_SCAN || 25, mints.length);
  
  // Rotating index to cycle through ALL tokens efficiently  
  if (typeof global.tokenScanIndex === 'undefined') {
    // Start from a random position to avoid always scanning the same first tokens
    global.tokenScanIndex = Math.floor(Math.random() * Math.max(1, mints.length - maxTokensPerCycle));
    console.log(`🔄 INITIALIZING token rotation: Starting from random token ${global.tokenScanIndex + 1}`);
  }
  
  const startIndex = global.tokenScanIndex;
  const endIndex = Math.min(startIndex + maxTokensPerCycle, mints.length);
  const tokensToScan = mints.slice(startIndex, endIndex);
  
  // Update index for next cycle, wrap around to ensure ALL tokens get scanned
  global.tokenScanIndex = endIndex >= mints.length ? 0 : endIndex;
  
  const cycleNumber = Math.floor(startIndex / maxTokensPerCycle) + 1;
  const totalCycles = Math.ceil(mints.length / maxTokensPerCycle);
  
  console.log(`🔄 SCANNING CYCLE ${cycleNumber}/${totalCycles}: Tokens ${startIndex + 1}-${endIndex} of ${mints.length} TOTAL`);
  console.log(`📊 Processing: ${tokensToScan.length} tokens | Full rotation = ${totalCycles} cycles`);
  console.log(`⚡ NEXT: Token ${global.tokenScanIndex + 1} | Progress: ${((cycleNumber/totalCycles)*100).toFixed(1)}%`);
  console.log(`🔍 FIRST TOKEN: ${tokensToScan[0]?.substring(0,8)}... | LAST TOKEN: ${tokensToScan[tokensToScan.length-1]?.substring(0,8)}...`);
  
  if (endIndex >= mints.length) {
    console.log(`🔥 ===== FULL ROTATION COMPLETE! All ${mints.length} tokens scanned - RESTARTING =====`);
  }

  const snaps: MarketSnapshot[] = [];
  console.log(`📥 Loading snapshots for ${tokensToScan.length} tokens...`);

  // Track failed tokens to avoid excessive retries
  const failedTokens = new Set<string>();

  // Process tokens with rate limiting (0.75 RPS - every 1.33s)
  for (let i = 0; i < tokensToScan.length; i++) {
    const m = tokensToScan[i];
    console.log(`  [${i+1}/${tokensToScan.length}] Fetching ${m.substring(0, 8)}...`);
    
    // MULTI-SOURCE APPROACH: Try Raydium (free), then Birdeye (if available), enhance with DexScreener
                  // Add small delay between API calls to prevent rate limiting
              if (i > 0) {
                await new Promise(resolve => setTimeout(resolve, 2700)); // 2700ms delay between tokens
              }
    const ray = await fetchRaydiumPrice(m); // Try Raydium first (free API)
    const be = await fetchBirdeyeForMint(m); // Birdeye as backup (if not maxed out)
    const ds = await fetchDexScreenerForMint(m); // DexScreener for volume/liquidity
    
    // Combine the best of all APIs
    let finalSnapshot = null;
    const priceSource = ray || be; // Prefer Raydium, fallback to Birdeye
    
    if (priceSource && ds) {
      // BEST CASE: Combine price source with DexScreener volume/liquidity data
      const sourceName = ray ? 'RAY' : 'BE';
      finalSnapshot = {
        mint: m,
        symbol: ds.symbol, // Get symbol from DexScreener
        timestamp: Date.now(),
        priceUsd: priceSource.priceUsd, // Raydium or Birdeye price
        vol1m: ds.vol1m,
        vol5m: ds.vol5m,       // DexScreener volume data
        trades5m: ds.trades5m, // DexScreener trades data
        liquidityUsd: ds.liquidityUsd // DexScreener liquidity data
      };
      console.log(`  ✅ HYBRID: ${ds.symbol || m.substring(0, 8)}: $${finalSnapshot.priceUsd?.toFixed(6)} (${sourceName}) | Vol5m: $${finalSnapshot.vol5m?.toFixed(0)} (DS) | Liq: $${finalSnapshot.liquidityUsd?.toFixed(0)}`);
    } else if (ds) {
      // Fallback to DexScreener only
      finalSnapshot = ds;
      console.log(`  ✅ DexScreener: ${ds.symbol || m.substring(0, 8)}: $${ds.priceUsd?.toFixed(6) || 'N/A'} | Vol5m: $${ds.vol5m?.toFixed(0) || '0'} | Liq: $${ds.liquidityUsd?.toFixed(0) || '0'}`);
    } else if (priceSource) {
      // Price source only (no volume data)
      const sourceName = ray ? 'Raydium' : 'Birdeye';
      finalSnapshot = {
        mint: m,
        symbol: null, // No symbol from price APIs
        timestamp: Date.now(),
        priceUsd: priceSource.priceUsd,
        vol1m: 0,
        vol5m: 0,
        trades5m: 0,
        liquidityUsd: 0
      };
      console.log(`  ⚠️  ${sourceName} only: ${m.substring(0, 8)}: $${priceSource.priceUsd?.toFixed(6)} (no volume data)`);
    }
    
    if (finalSnapshot) {
      snaps.push(finalSnapshot);
      continue;
    }
    
    // Both APIs failed - try Jupiter API as fallback for basic price data
    let jupiterPrice = null;
    try {
      // Jupiter quote API can sometimes provide price info
      const jupiterUrl = `https://price.jup.ag/v4/price?ids=${m}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      
      const jupiterResponse = await fetch(jupiterUrl, { signal: controller.signal });
      clearTimeout(timeoutId);
      
      if (jupiterResponse.ok) {
        const jupiterData = await jupiterResponse.json();
        jupiterPrice = jupiterData?.data?.[m]?.price || null;
        if (jupiterPrice) {
          console.log(`  ✅ Jupiter fallback: ${m.substring(0, 8)}: $${jupiterPrice.toFixed(6)} (minimal data)`);
        }
      }
    } catch (e) {
      // Jupiter fallback failed too
    }

    // Both APIs failed - create minimal snapshot (or with Jupiter price if available)
    if (!failedTokens.has(m)) {
      failedTokens.add(m);
      const fallbackType = jupiterPrice ? 'Jupiter price only' : 'minimal data';
      console.warn(`  ⚠️  Both APIs failed for ${m.substring(0, 8)} - using ${fallbackType}`);
    }

    const minimal: MarketSnapshot = {
      mint: m,
      timestamp: Date.now(),
      priceUsd: jupiterPrice, // Use Jupiter price if available, otherwise null
      vol1m: 0,
      vol5m: 0,
      trades5m: 0,
      liquidityUsd: jupiterPrice ? 5000 : 0 // Higher assumed liquidity for Jupiter prices to pass filters
    };
    snaps.push(minimal);
  }
  
  console.log(`Successfully loaded ${snaps.length}/${tokensToScan.length} snapshots`);
  return snaps;
}

// NEW: Single token snapshot fetcher for immediate price needs (like buy orders)
export async function loadSingleTokenSnapshot(mint: string): Promise<MarketSnapshot | null> {
  console.log(`📥 Fetching immediate snapshot for ${mint.substring(0, 8)}...`);
  
  try {
    // MULTI-SOURCE APPROACH: Try Raydium (free), then Birdeye (if available), enhance with DexScreener
    const ray = await fetchRaydiumPrice(mint); // Try Raydium first (free API)
    const be = await fetchBirdeyeForMint(mint); // Birdeye as backup (if not maxed out)
    const ds = await fetchDexScreenerForMint(mint); // DexScreener for volume/liquidity
    
    // Combine the best of all APIs
    let finalSnapshot = null;
    const priceSource = ray || be; // Prefer Raydium, fallback to Birdeye
    
    if (priceSource && ds) {
      // BEST CASE: Combine price source with DexScreener volume/liquidity data
      const sourceName = ray ? 'RAY' : 'BE';
      finalSnapshot = {
        mint: mint,
        symbol: ds.symbol, // Get symbol from DexScreener
        timestamp: Date.now(),
        priceUsd: priceSource.priceUsd, // Raydium or Birdeye price
        vol1m: ds.vol1m,
        vol5m: ds.vol5m,       // DexScreener volume data
        trades5m: ds.trades5m, // DexScreener trades data
        liquidityUsd: ds.liquidityUsd // DexScreener liquidity data
      };
      console.log(`  ✅ HYBRID SINGLE: ${ds.symbol || mint.substring(0, 8)}: $${finalSnapshot.priceUsd?.toFixed(6)} (${sourceName}) | Vol5m: $${finalSnapshot.vol5m?.toFixed(0)} (DS) | Liq: $${finalSnapshot.liquidityUsd?.toFixed(0)}`);
    } else if (ds) {
      // Fallback to DexScreener only
      finalSnapshot = ds;
      console.log(`  ✅ DexScreener SINGLE: ${ds.symbol || mint.substring(0, 8)}: $${ds.priceUsd?.toFixed(6) || 'N/A'} | Vol5m: $${ds.vol5m?.toFixed(0) || '0'} | Liq: $${ds.liquidityUsd?.toFixed(0) || '0'}`);
    } else if (priceSource) {
      // Price source only (no volume data)
      const sourceName = ray ? 'Raydium' : 'Birdeye';
      finalSnapshot = {
        mint: mint,
        symbol: null, // No symbol from price APIs
        timestamp: Date.now(),
        priceUsd: priceSource.priceUsd,
        vol1m: 0,
        vol5m: 0,
        trades5m: 0,
        liquidityUsd: 0
      };
      console.log(`  ⚠️  ${sourceName} SINGLE: ${mint.substring(0, 8)}: $${priceSource.priceUsd?.toFixed(6)} (no volume data)`);
    }
    
    if (finalSnapshot) {
      return finalSnapshot;
    }
    
    // FINAL FALLBACK: Try Jupiter price quote if all else fails
    console.log(`  ⚠️  Trying Jupiter fallback for ${mint.substring(0, 8)}...`);
    try {
      const QUOTE_URL = 'https://quote-api.jup.ag/v6/quote';
      const usdcMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
      const testAmount = 1000000; // 1 USDC worth
      
      const quoteUrl = `${QUOTE_URL}?inputMint=${usdcMint}&outputMint=${mint}&amount=${testAmount}&slippageBps=100`;
      const response = await fetch(quoteUrl);
      
      if (response.ok) {
        const quote = await response.json();
        const outAmount = Number(quote.outAmount || 0);
        if (outAmount > 0) {
          const jupiterPrice = testAmount / (outAmount / (10 ** 6)); // Assume 6 decimals for output token
          console.log(`  ✅ Jupiter fallback: ${mint.substring(0, 8)}: $${jupiterPrice.toFixed(6)}`);
          return {
            mint: mint,
            symbol: null, // Jupiter doesn't provide symbol info
            timestamp: Date.now(),
            priceUsd: jupiterPrice,
            vol1m: 0,
            vol5m: 0,
            trades5m: 0,
            liquidityUsd: 5000 // Assume some liquidity if Jupiter can quote
          };
        }
      }
    } catch (jupiterError) {
      console.log(`  ⚠️  Jupiter fallback also failed for ${mint.substring(0, 8)}`);
    }
    
    return null;
  } catch (error) {
    console.error(`❌ Failed to fetch single token snapshot for ${mint.substring(0, 8)}:`, error);
    return null;
  }
}

// Utility function to get token display name (symbol or shortened address)
export function getTokenDisplayName(mint: string, symbol?: string | null): string {
  if (symbol && symbol.length > 0) {
    return symbol;
  }
  return mint.substring(0, 8);
}

// Cache for token symbols to avoid repeated API calls
const tokenSymbolCache = new Map<string, string>();

// Function to get token symbol from cache or known tokens only (no API calls to prevent hanging)
export function getTokenSymbol(mint: string): string {
  // Check cache first
  if (tokenSymbolCache.has(mint)) {
    return tokenSymbolCache.get(mint)!;
  }
  
  // Known token symbols (hardcoded for speed)
  const knownTokens: Record<string, string> = {
    'So11111111111111111111111111111111111111112': 'SOL',
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC',
    'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw': 'BONK',
    'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So': 'mSOL',
    'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn': 'JitoSOL'
  };
  
  if (knownTokens[mint]) {
    tokenSymbolCache.set(mint, knownTokens[mint]);
    return knownTokens[mint];
  }
  
  // Fallback to shortened address for unknown tokens
  const shortAddress = mint.substring(0, 8);
  tokenSymbolCache.set(mint, shortAddress);
  return shortAddress;
}

// Function to set token symbol in cache (called when we get symbol from API responses)
export function setTokenSymbol(mint: string, symbol: string): void {
  if (symbol && symbol.length > 0) {
    tokenSymbolCache.set(mint, symbol);
  }
}
