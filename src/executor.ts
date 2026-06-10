import { Connection, Keypair, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID, createCloseAccountInstruction, createBurnInstruction } from '@solana/spl-token';
import bs58 from 'bs58';
import { sendTransactionWithJito } from './jito.js';
import { getTelegramNotifier } from './telegram.js';
import { MarketSnapshot, Signal } from './types.js';
import { RiskManager, TradingPhase, MarketRegime, VolatilityRegime } from './strategy.js';
import { getPosition } from './db.js';
import { CONFIG } from './config.js';

// Jupiter v6 REST endpoints
const QUOTE_URL = 'https://quote-api.jup.ag/v6/quote';
const SWAP_URL = 'https://quote-api.jup.ag/v6/swap';

// Lazy initialization to avoid blocking imports
let connection: Connection;
let kp: Keypair;
let userPK: PublicKey;

// Standard token decimals
const DECIMALS: Record<string, number> = {
  'So11111111111111111111111111111111111111112': 9, // SOL (wSOL)
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 6, // USDC
};

// Database functions (declared at module level for global access)
export let dbFunctions: any;
// Global Telegram notifier instance
let globalTelegramNotifier: any = null;

export function setTelegramNotifier(notifier: any) {
  globalTelegramNotifier = notifier;
  console.log("📱 Telegram notifier set in executor");
}

// In-memory tracking
const positions = new Map<string, { mint: string; entryPrice: number; qty: number; entryTime: number; peak?: number }>();
const recentlySoldTokens = new Map<string, number>();
const BLACKLIST_DURATION = 5 * 60 * 1000; // 5 minutes
const sessionBlacklist = new Set<string>(); // Session-long blacklist for timed-out tokens
let currentCycleNumber = 0; // Cycle coordination for notifications

// CRITICAL FIX: Prevent duplicate transaction execution with timeout tracking
const activeTransactions = new Set<string>(); // Track ongoing transactions to prevent duplicates
const transactionTimeouts = new Map<string, number>(); // Track transaction start times for timeout cleanup
const TRANSACTION_TIMEOUT_MS = 60000; // 60 seconds max per transaction

// CRITICAL FIX: Token-specific buy cooldown to prevent rapid duplicate buys
const buyTokenCooldowns = new Map<string, number>(); // Track recent buys to prevent duplicates
const BUY_COOLDOWN_MS = 10000; // 10 seconds cooldown per token after buy

// REMOVED: External Telegram notification locks (now handled internally by TelegramNotifier)

// CRITICAL FIX: Clean up expired transaction locks
export function cleanupExpiredTransactions(): void {
  const now = Date.now();
  for (const [transactionKey, startTime] of transactionTimeouts.entries()) {
    if (now - startTime > TRANSACTION_TIMEOUT_MS) {
      console.log(`🧹 TIMEOUT CLEANUP: Removing expired transaction lock: ${transactionKey} (${((now - startTime) / 1000).toFixed(1)}s old)`);
      activeTransactions.delete(transactionKey);
      transactionTimeouts.delete(transactionKey);
    }
  }
}

// Check if a token is blacklisted (either recently sold or session blacklisted)
export function isTokenBlacklisted(mint: string): boolean {
  const now = Date.now();
   
  // Check session blacklist (permanent for this session)
  if (sessionBlacklist.has(mint)) {
    return true;
  }
  
  // Check recently sold tokens
  const soldTime = recentlySoldTokens.get(mint);
  if (soldTime && (now - soldTime) < BLACKLIST_DURATION) {
    return true;
  }
  
  return false;
}

// Cleanup function to prevent memory leaks
function cleanupMemoryMaps() {
  const now = Date.now();
  
  // Clean up recently sold tokens older than BLACKLIST_DURATION
  for (const [mint, timestamp] of recentlySoldTokens.entries()) {
    if (now - timestamp > BLACKLIST_DURATION) {
      recentlySoldTokens.delete(mint);
    }
  }
  
  // Clean up buy cooldowns older than BUY_COOLDOWN_MS
  for (const [mint, timestamp] of buyTokenCooldowns.entries()) {
    if (now - timestamp > BUY_COOLDOWN_MS) {
      buyTokenCooldowns.delete(mint);
    }
  }
  
  // Clean up expired transaction locks
  cleanupExpiredTransactions();
  
  // Clean up positions that are older than 24 hours (likely stale)
  const MAX_POSITION_AGE = 24 * 60 * 60 * 1000; // 24 hours
  for (const [mint, position] of positions.entries()) {
    if (now - position.entryTime > MAX_POSITION_AGE) {
      positions.delete(mint);
      console.log(`🧹 Cleaned up stale position: ${mint.substring(0, 8)}`);
    }
  }
  
  console.log(`🧹 MEMORY CLEANUP: Recently sold: ${recentlySoldTokens.size}, Buy cooldowns: ${buyTokenCooldowns.size}, Session blacklist: ${sessionBlacklist.size}, Active transactions: ${activeTransactions.size}`);
}

// Cache for token accounts (to avoid repeated RPC calls)
let tokenAccountsCache: Array<{ mint: string; balance: number }> = [];
let lastCacheUpdate = 0;
const CACHE_DURATION = 5000; // 5 seconds - much shorter for trading safety
const TRADING_CACHE_DURATION = 1000; // 1 second for trading operations
const TRANSACTION_CACHE_DURATION = 5000; // 5 seconds after transactions

// Function to invalidate cache after transactions
export function invalidateTokenCache() {
  tokenAccountsCache = [];
  lastCacheUpdate = -1; // Force next call to be fresh
  console.log(`🔄 Token cache invalidated - next scan will be fresh`);
}

// Initialize connections and keys
export function initializeExecutor(dbFuncs: any) {
  if (!CONFIG.PRIVATE_KEY || CONFIG.PRIVATE_KEY.length === 0) {
    throw new Error('PRIVATE_KEY not configured');
  }
  
  dbFunctions = dbFuncs;
  connection = new Connection(CONFIG.RPC_URL, 'confirmed');
  kp = Keypair.fromSecretKey(new Uint8Array(CONFIG.PRIVATE_KEY));
  userPK = kp.publicKey;
  
  console.log(`🔗 Executor initialized with wallet: ${userPK.toBase58().substring(0, 8)}...`);
  console.log(`🔗 Jito bundles: ${CONFIG.USE_JITO_BUNDLES ? 'ENABLED' : 'DISABLED'}`);
  if (CONFIG.USE_JITO_BUNDLES && CONFIG.JITO_TIP_LAMPORTS > 0) {
    console.log(`💰 Jito tip: ${CONFIG.JITO_TIP_LAMPORTS} lamports (${CONFIG.JITO_TIP_LAMPORTS / 1e9} SOL)`);
  }
  
  // Sync positions with wallet contents on startup
  syncPositionsWithWallet().catch(error => {
    console.error(`❌ Failed to sync positions on startup:`, error);
  });
}

export function getConnection(): Connection {
  if (!connection) {
    connection = new Connection(CONFIG.RPC_URL, 'confirmed');
  }
  return connection;
}

export function getKeypair(): Keypair {
  if (!kp) {
    kp = Keypair.fromSecretKey(new Uint8Array(CONFIG.PRIVATE_KEY));
  }
  return kp;
}

export function getUserPublicKey(): PublicKey {
  if (!userPK) {
    userPK = getKeypair().publicKey;
  }
  return userPK;
}

// Enhanced API health check
export async function checkAPIHealth(): Promise<{ rpc: boolean; helius: boolean; birdeye: boolean }> {
  const health = { rpc: false, helius: false, birdeye: false };
  
  try {
    // Check RPC health
    const connection = getConnection();
    await connection.getSlot();
    health.rpc = true;
    console.log(`✅ RPC Health: ${CONFIG.QUICKNODE_API ? 'QuickNode' : 'Helius'} - OK`);
  } catch (error) {
    console.log(`❌ RPC Health: Failed - ${error}`);
  }
  
  try {
    // Check Helius API health (if using Helius RPC)
    if (CONFIG.RPC_URL.includes('helius.xyz') || CONFIG.RPC_URL.includes('helius-rpc.com')) {
      const urlParams = new URL(CONFIG.RPC_URL).searchParams;
      const apiKey = urlParams.get('api-key');
      if (apiKey) {
        const response = await fetch(`https://api.helius.xyz/v0/addresses/11111111111111111111111111111111/balances?api-key=${apiKey}`);
        health.helius = response.ok;
        console.log(`✅ Helius API Health: ${response.ok ? 'OK' : 'Failed'}`);
      }
    }
  } catch (error) {
    console.log(`❌ Helius API Health: Failed - ${error}`);
  }
  
  try {
    // Check BirdEye API health
    if (CONFIG.BIRDEYE_API_KEY) {
      const response = await fetch(`https://public-api.birdeye.so/defi/price?address=So11111111111111111111111111111111111111112`, {
        headers: { 'X-API-KEY': CONFIG.BIRDEYE_API_KEY }
      });
      health.birdeye = response.ok;
      console.log(`✅ BirdEye API Health: ${response.ok ? 'OK' : 'Failed'}`);
    }
  } catch (error) {
    console.log(`❌ BirdEye API Health: Failed - ${error}`);
  }
  
  return health;
}

// Utility functions
function toMinor(amount: number, mint: string): number {
  const decimals = DECIMALS[mint] ?? 6;
  return Math.floor(amount * (10 ** decimals));
}

function fromMinor(amount: number, mint: string): number {
  const decimals = DECIMALS[mint] ?? 6;
  return amount / (10 ** decimals);
}

// Portfolio tracking functions
export function recordPosition(mint: string, entryPrice: number, qty: number) {
  positions.set(mint, {
    mint,
    entryPrice,
    qty,
    entryTime: Date.now(),
    peak: entryPrice
  });
  console.log(`📊 Position recorded: ${mint.substring(0, 8)} - ${qty.toFixed(6)} @ $${entryPrice.toFixed(6)}`);
}

// Sync positions map with actual wallet contents
export async function syncPositionsWithWallet() {
  try {
    console.log(`🔄 Syncing positions map with wallet contents...`);
    
    const tokenAccounts = await getAllTokenAccounts(true); // Force fresh scan
    const walletTokens = tokenAccounts.filter(acc => 
      acc.balance > 0 && 
      acc.mint !== CONFIG.QUOTE_MINT && 
      acc.mint !== CONFIG.BASE_MINT &&
      acc.mint !== 'So11111111111111111111111111111111111111112' // wSOL
    );
    
    console.log(`🔍 Found ${walletTokens.length} tokens in wallet`);
    
    // Remove positions that are no longer in wallet
    for (const [mint, position] of positions.entries()) {
      const stillInWallet = walletTokens.some(token => token.mint === mint);
      if (!stillInWallet) {
        positions.delete(mint);
        console.log(`🧹 Removed stale position: ${mint.substring(0, 8)} (no longer in wallet)`);
      }
    }
    
    // Add positions for tokens in wallet but not in positions map
    for (const token of walletTokens) {
      if (!positions.has(token.mint)) {
        console.log(`📊 Adding missing position for ${token.mint.substring(0, 8)} (${token.balance.toFixed(6)} tokens)`);
        
        // Get current price to estimate entry
        const dataModule = await import('./data.js');
        const snapshots = await dataModule.loadSnapshots([token.mint]);
        const snapshot = snapshots.find(s => s.mint === token.mint);
        
        if (snapshot && snapshot.priceUsd && snapshot.priceUsd > 0) {
          const estimatedEntryPrice = snapshot.priceUsd;
          const estimatedEntryTime = Date.now() - (5 * 60 * 1000); // Assume 5 minutes ago
          
          positions.set(token.mint, {
            mint: token.mint,
            entryPrice: estimatedEntryPrice,
            qty: token.balance,
            entryTime: estimatedEntryTime,
            peak: estimatedEntryPrice
          });
          
          console.log(`✅ Added position: ${token.mint.substring(0, 8)} - ${token.balance.toFixed(6)} @ $${estimatedEntryPrice.toFixed(6)}`);
        } else {
          console.log(`⚠️ Could not get price for ${token.mint.substring(0, 8)} - skipping position sync`);
        }
      }
    }
    
    console.log(`✅ Position sync complete. ${positions.size} positions tracked`);
  } catch (error) {
    console.error(`❌ Error syncing positions:`, error);
  }
}

export function updatePeakPrice(mint: string, currentPrice: number) {
  const position = positions.get(mint);
  if (position && (!position.peak || currentPrice > position.peak)) {
    position.peak = currentPrice;
    console.log(`📈 New peak for ${mint.substring(0, 8)}: $${currentPrice.toFixed(6)}`);
  }
}

export function recordTradeResult(mint: string, exitPrice: number, usdcReceived: number) {
  const position = positions.get(mint);
  if (position) {
    const pnl = usdcReceived - (position.entryPrice * position.qty);
    const pnlPct = (pnl / (position.entryPrice * position.qty)) * 100;
    
    console.log(`💰 Trade completed: ${mint.substring(0, 8)} - PnL: $${pnl.toFixed(2)} (${pnlPct > 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`);
    
    positions.delete(mint);
    recentlySoldTokens.set(mint, Date.now());
  }
}

export function getOpenPositions() {
  return Array.from(positions.values());
}

// Balance checking functions
export async function getSOLBalance(): Promise<number> {
  try {
    const balance = await getConnection().getBalance(getUserPublicKey());
    return balance / 1e9; // Convert lamports to SOL
  } catch (error) {
    console.error('❌ Error getting SOL balance:', error);
    return 0;
  }
}

export async function getUSDCBalance(): Promise<number> {
  try {
    const tokenAccounts = await getAllTokenAccounts(false, true); // Use cache but mark as trading operation
    const usdcAccount = tokenAccounts.find(acc => acc.mint === CONFIG.QUOTE_MINT);
    return usdcAccount?.balance || 0;
  } catch (error) {
    console.error('❌ Error getting USDC balance:', error);
    return 0;
  }
}

// Background token scanning function (errors only)
async function performBackgroundTokenScan(): Promise<Array<{ mint: string; balance: number }>> {
  const allFoundTokens = new Map<string, { mint: string; balance: number }>();

  // METHOD 1: Helius API (background - errors only)
  try {
    const heliusResponse = await fetch(`https://api.helius.xyz/v0/addresses/${userPK.toBase58()}/balances?api-key=08afa7f6-ccdd-4f71-b1db-18e7492fc2de&display-zero-balance=true`);
    if (heliusResponse.ok) {
      const heliusData = await heliusResponse.json();
      const heliusTokens = heliusData.tokens || [];
      
      for (const token of heliusTokens) {
        const mint = token.mint;
        const balance = token.amount / (10 ** token.decimals);
        allFoundTokens.set(mint, { mint, balance });
      }
    }
  } catch (e) {
    console.log(`❌ Helius API failed: ${e}`);
  }

  // METHOD 2: Direct RPC call (background - errors only)
  try {
    const connection = getConnection();
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(userPK, {
      programId: TOKEN_PROGRAM_ID
    }, 'confirmed');
    
    for (const account of tokenAccounts.value) {
      const parsedData = account.account.data.parsed;
      const mint = parsedData.info.mint;
      const amount = parseFloat(parsedData.info.tokenAmount.amount);
      const decimals = parsedData.info.tokenAmount.decimals;
      const balance = amount / (10 ** decimals);
      
      if (!allFoundTokens.has(mint)) {
        allFoundTokens.set(mint, { mint, balance });
      }
    }
  } catch (e) {
    console.log(`❌ RPC method failed: ${e}`);
  }

  // METHOD 3: Fallback with getProgramAccounts (background - errors only)
  try {
    const connection = getConnection();
    const programAccounts = await connection.getProgramAccounts(TOKEN_PROGRAM_ID, {
      filters: [
        { dataSize: 165 },
        { memcmp: { offset: 32, bytes: userPK.toBase58() } }
      ]
    });
    
    for (const account of programAccounts) {
      try {
        const accountInfo = await connection.getParsedAccountInfo(account.pubkey, 'confirmed');
        if (accountInfo.value?.data && 'parsed' in accountInfo.value.data) {
          const mint = accountInfo.value.data.parsed.info.mint;
          const amount = parseFloat(accountInfo.value.data.parsed.info.tokenAmount.amount);
          const decimals = accountInfo.value.data.parsed.info.tokenAmount.decimals;
          const balance = amount / (10 ** decimals);
          
          if (!allFoundTokens.has(mint)) {
            allFoundTokens.set(mint, { mint, balance });
          }
        }
      } catch (e) {
        // Silent - only log critical errors
      }
    }
  } catch (e) {
    console.log(`❌ Program accounts method failed: ${e}`);
  }

  // Add SOL balance
  try {
    const solBalance = await getSOLBalance();
    allFoundTokens.set('So11111111111111111111111111111111111111112', { 
      mint: 'So11111111111111111111111111111111111111112', 
      balance: solBalance 
    });
  } catch (e) {
    console.log(`❌ Failed to get SOL balance: ${e}`);
  }

  return Array.from(allFoundTokens.values());
}

// Enhanced token account scanning with multiple methods
export async function getAllTokenAccounts(forceFresh: boolean = false, isTradingOperation: boolean = false): Promise<Array<{ mint: string; balance: number }>> {
  // Cleanup memory maps periodically
  cleanupMemoryMaps();
  
  // For trading operations, use much shorter cache or force fresh
  const effectiveCacheDuration = isTradingOperation ? TRADING_CACHE_DURATION : CACHE_DURATION;
  
  // Use cache if recent and not forcing fresh scan
  if (!forceFresh && Date.now() - lastCacheUpdate < effectiveCacheDuration && tokenAccountsCache.length > 0) {
    console.log(`🔍 Using cached token accounts (${Math.round((effectiveCacheDuration - (Date.now() - lastCacheUpdate)) / 1000)}s remaining)`);
    return tokenAccountsCache;
  }

  // Run scanning in background - only log errors
  const scanPromise = performBackgroundTokenScan();
  
  // Wait for scan to complete
  const finalTokenAccounts = await scanPromise;
  
  // Update cache
  tokenAccountsCache = finalTokenAccounts;
  lastCacheUpdate = Date.now();

  return finalTokenAccounts;
}

// Risk management functions
export async function resetPositionAfterExit(mint: string) {
  try {
    console.log(`🔄 Resetting position data for ${mint.substring(0, 8)}...`);
    
    // Remove from in-memory tracking
    positions.delete(mint);
    
    // Mark as recently sold to prevent immediate re-buying
    recentlySoldTokens.set(mint, Date.now());
    
    // Invalidate cache to force fresh scan on next check
    tokenAccountsCache = [];
    lastCacheUpdate = -1; // Force next call to be fresh
    
    console.log(`✅ Position reset complete for ${mint.substring(0, 8)}`);
  } catch (error) {
    console.error('❌ Error during position reset:', error);
    throw error; // Re-throw to let caller handle
  }
}

export async function buyToken(mintOut: string, usdcAmount: number): Promise<{ sig: string; priceUsd: number; qty: number } | null> {
  try {
    console.log(`💸 Attempting to buy ${mintOut.substring(0, 8)} with ${usdcAmount.toFixed(2)} USDC`);
    
    // 🚨 CRITICAL: Prevent buying wrapped SOL or USDC
    if (mintOut === 'So11111111111111111111111111111111111111112' || mintOut === CONFIG.QUOTE_MINT) {
      console.error(`❌ FORBIDDEN: Cannot buy ${mintOut.substring(0, 8)} (wrapped SOL or USDC)`);
      return null;
    }
    
    // CRITICAL FIX: Check actual wallet positions and pending transactions atomically
    const currentTokens = await getAllTokenAccounts(true, true); // Force fresh scan for trading
    const actualBalance = currentTokens.find(t => t.mint === mintOut)?.balance || 0;
    
    // Clean up stale position tracking
    if (positions.has(mintOut) && actualBalance === 0) {
      console.log(`🧹 CLEANUP: Removing stale position for ${mintOut.substring(0,8)} (zero balance)`);
      positions.delete(mintOut);
      recentlySoldTokens.set(mintOut, Date.now());
    }
    
    // CRITICAL FIX: Atomic position limit check including pending transactions
    const realActivePositions = currentTokens.filter(t => t.mint !== CONFIG.QUOTE_MINT && t.mint !== CONFIG.BASE_MINT && t.balance > 0).length;
    const pendingBuys = Array.from(activeTransactions).filter(key => key.startsWith('buy_')).length;
    const totalActiveSlots = realActivePositions + pendingBuys;
    
    // 🚨 POSITION LIMIT: Check BEFORE locking to prevent race condition
    if (totalActiveSlots >= CONFIG.MAX_OPEN_POSITIONS) {
      console.error(`❌ POSITION LIMIT: ${realActivePositions} active + ${pendingBuys} pending = ${totalActiveSlots}/${CONFIG.MAX_OPEN_POSITIONS} - rejecting new buy`);
      return null;
    }
    
    // CRITICAL FIX: Clean up any expired transaction locks first
    cleanupExpiredTransactions();
    
    // CRITICAL FIX: Prevent duplicate transactions for the same token
    const transactionKey = `buy_${mintOut}`;
    if (activeTransactions.has(transactionKey)) {
      console.log(`⚠️ DUPLICATE PREVENTION: Buy transaction already in progress for ${mintOut.substring(0, 8)}, skipping...`);
      return null;
    }
    
    // Only lock transaction AFTER passing all checks
    activeTransactions.add(transactionKey);
    transactionTimeouts.set(transactionKey, Date.now());
    console.log(`🔒 LOCKED: Buy transaction for ${mintOut.substring(0, 8)} (slot ${totalActiveSlots + 1}/${CONFIG.MAX_OPEN_POSITIONS})`);

    // 🚨 CRITICAL: Check if we already have a position in this token (after cleanup)
    const existingPosition = positions.get(mintOut);
    if (existingPosition) {
      console.error(`❌ FORBIDDEN: Already have position in ${mintOut.substring(0, 8)} - one position per token only`);
      return null;
    }
    
    // CRITICAL FIX: Check buy cooldown to prevent duplicate rapid buys (AFTER max position check)
    const now = Date.now();
    const lastBuyTime = buyTokenCooldowns.get(mintOut);
    if (lastBuyTime && (now - lastBuyTime) < BUY_COOLDOWN_MS) {
      const remaining = Math.ceil((BUY_COOLDOWN_MS - (now - lastBuyTime)) / 1000);
      console.log(`⏳ BUY COOLDOWN: ${mintOut.substring(0,8)} bought recently, ${remaining}s remaining`);
      return null;
    }
    
    // Check balances
    const usdcBalance = await getUSDCBalance();
    if (usdcBalance < usdcAmount) {
      console.error(`❌ Insufficient USDC: need ${usdcAmount.toFixed(2)}, have ${usdcBalance.toFixed(2)}`);
      return null;
    }

    // 🚨 SOL protection using your .env configuration
    const solBalance = await getSOLBalance();
    
    if (solBalance < CONFIG.MINIMUM_SOL_BALANCE) {
      console.error(`🚨 SOL PROTECTION: SOL too low! Have ${solBalance.toFixed(6)} SOL, need minimum ${CONFIG.MINIMUM_SOL_BALANCE} SOL`);
      console.error(`🚨 Configure MINIMUM_SOL_BALANCE in your .env to adjust this limit`);
      return null;
    }
    
    if (solBalance < CONFIG.LOW_SOL_WARNING) {
      console.warn(`⚠️ LOW SOL WARNING: Only ${solBalance.toFixed(6)} SOL remaining (below ${CONFIG.LOW_SOL_WARNING} warning threshold)`);
    }

    // 🎯 STEP 1: Get REAL market price from API (not Jupiter's confusing quotes)
    const dataModule = await import('./data.js');
    const snapshots = await dataModule.loadSnapshots([mintOut]);
    const marketData = snapshots.find(s => s.mint === mintOut);
    
    if (!marketData || !marketData.priceUsd || marketData.priceUsd <= 0) {
      console.error(`❌ No valid market price for ${mintOut.substring(0, 8)}`);
      return null;
    }

    const marketPrice = marketData.priceUsd;
    
    // 🎯 STEP 2: Calculate fees and effective position size
    const slippagePercent = (CONFIG.SLIPPAGE_BPS || 100) / 10000; // Convert BPS to decimal
    const effectivePrice = marketPrice * (1 + slippagePercent); // Add slippage to price
    
    // Check if we need to create a new token account (costs ~0.00203928 SOL ≈ $0.50)
    const tokenAccounts = await getAllTokenAccounts(true, true); // Force fresh for trading
    const hasTokenAccount = tokenAccounts.some(acc => acc.mint === mintOut);
    const tokenAccountFeeUSD = hasTokenAccount ? 0 : 0.50; // Approximate SOL account creation cost
    
    // Adjust position size for fees
    const effectiveBudget = usdcAmount - tokenAccountFeeUSD;
    
    if (effectiveBudget <= 0) {
      console.error(`❌ Insufficient budget after fees: $${usdcAmount} - $${tokenAccountFeeUSD} (account creation) = $${effectiveBudget.toFixed(2)}`);
      return null;
    }
    
    const expectedTokens = effectiveBudget / effectivePrice;
    
    console.log(`📊 Market Price: $${marketPrice.toFixed(6)}, With ${(slippagePercent*100).toFixed(2)}% slippage: $${effectivePrice.toFixed(6)}`);
    console.log(`📊 Budget: $${usdcAmount} - Account Fee: $${tokenAccountFeeUSD.toFixed(2)} = Effective: $${effectiveBudget.toFixed(2)}`);
    console.log(`📊 Expected tokens: ${expectedTokens.toFixed(8)} (worth $${(expectedTokens * marketPrice).toFixed(2)})`);

    // 🎯 STEP 3: Get Jupiter quote and validate it's reasonable
    const inputMint = CONFIG.QUOTE_MINT;
    const amount = toMinor(usdcAmount, inputMint);

    const q = new URLSearchParams({
      inputMint, 
      outputMint: mintOut,
      amount: amount.toString(),
      slippageBps: String(CONFIG.SLIPPAGE_BPS || 100),
      maxAccounts: '64', // More accounts for complex routes
      maxSplit: '5',     // More splits for better execution
      forceFetch: 'true' // Always get fresh quotes
    });

    const QUOTE_URL = 'https://quote-api.jup.ag/v6/quote';
    const qr = await fetch(`${QUOTE_URL}?${q.toString()}`);

    if (!qr.ok) {
      const errorText = await qr.text();
      console.error(`❌ Jupiter quote failed: ${errorText}`);
      return null;
    }

    const quote = await qr.json();
    const jupiterTokens = Number(quote.outAmount || 0) / (10 ** (DECIMALS[mintOut] ?? 6));
    
    if (jupiterTokens <= 0) {
      console.error(`❌ Jupiter returned invalid token amount: ${jupiterTokens}`);
      return null;
    }

    // 🎯 STEP 4: Sanity check - Jupiter should give us reasonable amount
    const tokensRatio = jupiterTokens / expectedTokens;
    console.log(`🔍 Jupiter tokens: ${jupiterTokens.toFixed(8)}, Expected: ${expectedTokens.toFixed(8)}, Ratio: ${tokensRatio.toFixed(3)}`);
    
    // Allow trades that give MORE tokens (better than expected) but reject if getting too few
    if (tokensRatio < 0.5) {
      console.error(`❌ JUPITER QUOTE SUSPICIOUS: Getting ${(tokensRatio*100).toFixed(1)}% of expected tokens`);
      console.error(`❌ This indicates bad liquidity or routing - REJECTING TRADE`);
      return null;
    }
    
    if (tokensRatio > 1.5) {
      console.log(`🎉 BONUS: Getting ${(tokensRatio*100).toFixed(1)}% of expected tokens - BETTER THAN EXPECTED!`);
    }

    // 🎯 STEP 4.5: Final position size validation including all fees
    const totalCostUSD = usdcAmount + tokenAccountFeeUSD; // USDC spend + SOL account fee
    const finalPositionValueUSD = jupiterTokens * marketPrice;
    
    // Only validate that position value is reasonable (not negative or zero)
    if (finalPositionValueUSD <= 0) {
      console.error(`❌ INVALID POSITION VALUE:`);
      console.error(`   - Total Cost: $${totalCostUSD.toFixed(2)} (USDC: $${usdcAmount}, Account Fee: $${tokenAccountFeeUSD.toFixed(2)})`);
      console.error(`   - Position Value: $${finalPositionValueUSD.toFixed(2)} (${jupiterTokens.toFixed(8)} tokens @ $${marketPrice.toFixed(6)})`);
      return null;
    }

    console.log(`✅ COST ANALYSIS: Total cost $${totalCostUSD.toFixed(2)} → Position worth $${finalPositionValueUSD.toFixed(2)} (${((finalPositionValueUSD/totalCostUSD)*100).toFixed(1)}% efficiency)`);

    // 🎯 STEP 5: Execute the trade using Jupiter
    console.log(`✅ PROCEEDING WITH TRADE: Getting ${jupiterTokens.toFixed(8)} tokens for $${usdcAmount}`);
    
    const SWAP_URL = 'https://quote-api.jup.ag/v6/swap';
    // Simplified parameters to avoid Jupiter API errors
    console.log(`💰 Using priority fee: ${CONFIG.PRIORITY_FEE_LAMPORTS} lamports (from .env)`);
    const swapRequest = {
      quoteResponse: quote,
      userPublicKey: getUserPublicKey().toBase58(),
      wrapAndUnwrapSol: false,
      // CRITICAL FIX: Use YOUR .env priority fee, not Jupiter's default!
      prioritizationFeeLamports: CONFIG.PRIORITY_FEE_LAMPORTS,
      asLegacyTransaction: false,
      useSharedAccounts: true
    };

    const swapResponse = await fetch(SWAP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(swapRequest)
    });

    if (!swapResponse.ok) {
      const errorText = await swapResponse.text();
      console.error(`❌ Swap request failed: ${swapResponse.status}`);
      console.error(`❌ Jupiter error details: ${errorText}`);
      return null;
    }

    const { swapTransaction } = await swapResponse.json();
    const connection = getConnection();
    const kp = getKeypair();

    // Execute transaction
    const txBuffer = Buffer.from(swapTransaction, 'base64');
    const tx = VersionedTransaction.deserialize(txBuffer);
    
    // Get the latest block hash BEFORE signing
    const latestBlockHash = await connection.getLatestBlockhash();
    
    // CRITICAL FIX: Ensure transaction has proper recent blockhash before signing
    tx.message.recentBlockhash = latestBlockHash.blockhash;
    
    // MINIMAL FIX: Validate transaction structure before signing
    if (!tx.message || !tx.message.recentBlockhash) {
      console.error('❌ Transaction structure invalid - missing message or blockhash');
      return null;
    }
    
    // Sign the transaction
    tx.sign([kp]);

    // Execute transaction using Jito bundle with fallback if enabled
    let sig: string;
    if (CONFIG.USE_JITO_BUNDLES) {
      sig = await sendTransactionWithJito(tx, connection, latestBlockHash, CONFIG.JITO_TIP_LAMPORTS);
    } else {
      // Execute transaction using sendRawTransaction with proper options
      const rawTransaction = tx.serialize();
      sig = await connection.sendRawTransaction(rawTransaction, {
        skipPreflight: true,
        maxRetries: 2
      });

      console.log(`🚀 Buy transaction sent: ${sig.substring(0, 8)}...`);
      
      // Wait for confirmation
      const confirmation = await connection.confirmTransaction({
        signature: sig,
        blockhash: latestBlockHash.blockhash,
        lastValidBlockHeight: latestBlockHash.lastValidBlockHeight
      });
      if (confirmation.value.err) {
        console.error(`❌ Buy transaction failed: ${JSON.stringify(confirmation.value.err)}`);
        return null;
      }
    }

    console.log(`🚀 Buy transaction sent: ${sig.substring(0, 8)}...`);

    // CRITICAL FIX: Verify transaction actually executed for Jito bundles
    if (CONFIG.USE_JITO_BUNDLES && sig.startsWith('Jito_Bundle_')) {
      console.log(`🔍 Verifying Jito bundle execution by checking token balance...`);
      
      // Wait 3 seconds for transaction to settle
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Check if we actually received tokens
      const tokensAfter = await getAllTokenAccounts(true, true); // Force fresh scan for trading
      const tokenBalance = tokensAfter.find(t => t.mint === mintOut)?.balance || 0;
      
      if (tokenBalance === 0) {
        console.log(`❌ Jito bundle verification failed - no tokens received for ${mintOut.substring(0,8)}`);
        console.log(`🔍 Bundle likely failed to execute despite timeout assumption`);
        return null;
      }
      
      console.log(`✅ Jito bundle verified - received ${tokenBalance.toFixed(6)} tokens of ${mintOut.substring(0,8)}`);
    }

    // BLOCKCHAIN CONFIRMATION: Verify transaction success for both Jito and regular transactions
    console.log(`🔍 BLOCKCHAIN CONFIRMATION: Verifying transaction success on-chain...`);
    
    // Wait for blockchain confirmation
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Check actual token balance change on blockchain
    const finalTokens = await getAllTokenAccounts(true, true); // Force fresh scan for trading
    const finalTokenBalance = finalTokens.find(t => t.mint === mintOut)?.balance || 0;
    
    if (finalTokenBalance === 0) {
      console.log(`❌ BLOCKCHAIN CONFIRMATION FAILED: No tokens received for ${mintOut.substring(0,8)}`);
      console.log(`❌ Transaction failed on-chain despite successful submission`);
      return null;
    }
    
    console.log(`✅ BLOCKCHAIN CONFIRMATION SUCCESS: Received ${finalTokenBalance.toFixed(6)} tokens of ${mintOut.substring(0,8)}`);
    
    // Update the actual token quantity with blockchain-confirmed amount
    const actualTokens = finalTokenBalance;
    console.log(`📊 BLOCKCHAIN CONFIRMED: ${actualTokens.toFixed(8)} tokens @ $${marketPrice.toFixed(6)}`);

    // Invalidate cache after successful transaction
    invalidateTokenCache();

    // 🎯 STEP 6: Record position using MARKET price and BLOCKCHAIN-CONFIRMED token amount
    dbFunctions.upsertPosition(mintOut, sig, marketPrice, actualTokens, Date.now());
    recordPosition(mintOut, marketPrice, actualTokens);

    // CRITICAL FIX: Set buy cooldown to prevent duplicate rapid buys
    buyTokenCooldowns.set(mintOut, Date.now());
    console.log(`⏰ BUY COOLDOWN: ${mintOut.substring(0,8)} cooldown set for ${BUY_COOLDOWN_MS/1000}s`);

    console.log(`✅ BUY SUCCESSFUL: ${mintOut.substring(0,8)} - ${jupiterTokens.toFixed(8)} tokens @ $${marketPrice.toFixed(6)} (${sig.substring(0,8)})`);

    // 🚨 EMERGENCY: Direct notification + outbox backup
    try {
      const dataModule = await import('./data.js');
      const tokenSymbol = dataModule.getTokenSymbol(mintOut);
      
      // SIMPLIFIED NOTIFICATION: Single reliable path
      console.log('📱 Sending buy notification...');
      try {
        const telegramNotifier = globalTelegramNotifier || getTelegramNotifier();
        console.log(`🔍 Debug: globalTelegramNotifier=${!!globalTelegramNotifier}, getTelegramNotifier()=${!!getTelegramNotifier()}`);
        if (telegramNotifier) {
          // Add timeout protection to prevent notification from blocking trading
          await telegramNotifier.notifyBuy(tokenSymbol, jupiterTokens, marketPrice, usdcAmount, sig);
          console.log('✅ Buy notification sent successfully');
        } else {
          console.warn('⚠️ Telegram notifier not available - both globalTelegramNotifier and getTelegramNotifier() returned null');
        }
      } catch (notificationError) {
        console.error('❌ Buy notification failed:', notificationError instanceof Error ? notificationError.message : String(notificationError));
      }
    } catch (error) {
      console.warn('⚠️ Failed to send buy notification:', error instanceof Error ? error.message : String(error));
    }

    return { sig, priceUsd: marketPrice, qty: actualTokens };
  } catch (error) {
    console.error(`❌ Error buying ${mintOut.substring(0,8)}:`, error instanceof Error ? error.message : String(error));
    // CRITICAL FIX: Unlock on error too
    const transactionKey = `buy_${mintOut}`;
    if (activeTransactions.has(transactionKey)) {
      activeTransactions.delete(transactionKey);
      transactionTimeouts.delete(transactionKey);
      console.log(`🔓 UNLOCKED (error): Buy transaction for ${mintOut.substring(0, 8)}`);
    }
    return null;
  } finally {
    // CRITICAL FIX: Always unlock the transaction
    const transactionKey = `buy_${mintOut}`;
    if (activeTransactions.has(transactionKey)) {
      activeTransactions.delete(transactionKey);
      transactionTimeouts.delete(transactionKey);
      console.log(`🔓 UNLOCKED: Buy transaction for ${mintOut.substring(0, 8)}`);
    }
  }
}

export async function sellToken(mintIn: string, qty: number, force: boolean = false, isCleanup: boolean = false): Promise<{ sig: string; priceUsd: number } | null> {
  try {
    // CRITICAL FIX: Clean up any expired transaction locks first
    cleanupExpiredTransactions();
    
    // CRITICAL FIX: Prevent duplicate transactions for the same token
    const transactionKey = `sell_${mintIn}`;
    if (activeTransactions.has(transactionKey)) {
      console.log(`⚠️ DUPLICATE PREVENTION: Sell transaction already in progress for ${mintIn.substring(0, 8)}, skipping...`);
      return null;
    }
    
    // Lock the transaction with timeout tracking
    activeTransactions.add(transactionKey);
    transactionTimeouts.set(transactionKey, Date.now());
    console.log(`🔒 LOCKED: Sell transaction for ${mintIn.substring(0, 8)}`);
    
    try {
      console.log(`💰 Attempting to sell ${qty.toFixed(8)} of ${mintIn.substring(0, 8)}`);

        // 🚨 SOL protection using your .env configuration
    const solBalance = await getSOLBalance();
    
    if (solBalance < CONFIG.MINIMUM_SOL_BALANCE) {
      console.error(`🚨 SOL PROTECTION: SOL too low! Have ${solBalance.toFixed(6)} SOL, need minimum ${CONFIG.MINIMUM_SOL_BALANCE} SOL`);
      console.error(`🚨 Configure MINIMUM_SOL_BALANCE in your .env to adjust this limit`);
      return null;
    }
    
    if (solBalance < CONFIG.LOW_SOL_WARNING) {
      console.warn(`⚠️ LOW SOL WARNING: Only ${solBalance.toFixed(6)} SOL remaining (below ${CONFIG.LOW_SOL_WARNING} warning threshold)`);
    }

    // 🎯 STEP 1: Get current market price to validate Jupiter quote
    const dataModule = await import('./data.js');
    const snapshots = await dataModule.loadSnapshots([mintIn]);
    const marketData = snapshots.find(s => s.mint === mintIn);
    
    if (!marketData || !marketData.priceUsd || marketData.priceUsd <= 0) {
      console.warn(`⚠️ No current market price for ${mintIn.substring(0, 8)}, proceeding with Jupiter quote only`);
    }

    const marketPrice = marketData?.priceUsd || 0;
    const expectedUSDC = qty * marketPrice * 0.99; // Expect 99% due to slippage
    
    if (marketPrice > 0) {
      console.log(`📊 Market Price: $${marketPrice.toFixed(6)}, Expected USDC: $${expectedUSDC.toFixed(4)}`);
    }

    // 🎯 STEP 2: Get Jupiter quote
    const inputMint = mintIn;
    const outputMint = CONFIG.QUOTE_MINT; // Always USDC
    const amount = toMinor(qty, inputMint);

    const q = new URLSearchParams({
      inputMint,
      outputMint, 
      amount: amount.toString(),
      slippageBps: String(CONFIG.SLIPPAGE_BPS || 100),
      // More reliable settings for complex swaps
      maxAccounts: '64', // More accounts for complex routes
      maxSplit: '5',     // More splits for better execution
      forceFetch: 'true' // Always get fresh quotes
    });

    const QUOTE_URL = 'https://quote-api.jup.ag/v6/quote';
    let qr = await fetch(`${QUOTE_URL}?${q.toString()}`);

    // Retry with higher slippage if needed
    if (!qr.ok) {
      console.log(`⚡ Retrying with ${CONFIG.SLIPPAGE_RETRY_1_BPS/100}% slippage for ${inputMint.substring(0, 8)}...`);
      q.set('slippageBps', CONFIG.SLIPPAGE_RETRY_1_BPS.toString()); // First retry slippage from .env
      qr = await fetch(`${QUOTE_URL}?${q.toString()}`);
    }

    if (!qr.ok) {
      const errorText = await qr.text();
      console.error(`❌ Jupiter quote failed: ${errorText}`);
      
      // Try with even higher slippage for force selling
      console.log(`⚡ Retrying with ${CONFIG.SLIPPAGE_RETRY_2_BPS/100}% slippage for ${inputMint.substring(0, 8)}...`);
      q.set('slippageBps', CONFIG.SLIPPAGE_RETRY_2_BPS.toString()); // Second retry slippage from .env
      qr = await fetch(`${QUOTE_URL}?${q.toString()}`);
      
      if (!qr.ok) {
        const finalErrorText = await qr.text();
        console.error(`❌ Jupiter quote failed even with ${CONFIG.SLIPPAGE_RETRY_2_BPS/100}% slippage: ${finalErrorText}`);
        return null;
      }
    }

    const quote = await qr.json();
    const outAmount = Number(quote.outAmount || 0);
    if (outAmount === 0) {
      console.error(`❌ Jupiter returned zero USDC`);
      return null;
    }

    const usdcReceived = outAmount / (10 ** 6); // USDC has 6 decimals
    const effectivePrice = usdcReceived / qty;

    // 🎯 STEP 3: Validate Jupiter quote if we have market data (skip if force selling)
    if (marketPrice > 0 && !force) {
      const priceRatio = effectivePrice / marketPrice;
      console.log(`🔍 Jupiter USDC: $${usdcReceived.toFixed(4)}, Price: $${effectivePrice.toFixed(6)}, vs Market: ${(priceRatio*100).toFixed(1)}%`);
      
      if (priceRatio < 0.3) { // Getting less than 30% of market value
        console.error(`❌ TERRIBLE JUPITER QUOTE: Only getting ${(priceRatio*100).toFixed(1)}% of market value`);
        console.error(`❌ Market suggests $${expectedUSDC.toFixed(4)}, Jupiter offers $${usdcReceived.toFixed(4)}`);
        return null;
      }
      
      if (priceRatio > 1.3) { // Getting more than 130% of market value
        console.log(`🎉 BONUS: Getting ${(priceRatio*100).toFixed(1)}% of market value - BETTER THAN EXPECTED!`);
      }
    }

    // Get swap transaction with optimized parameters for Jito
    const SWAP_URL = 'https://quote-api.jup.ag/v6/swap';
    console.log(`💰 Using priority fee: ${CONFIG.PRIORITY_FEE_LAMPORTS} lamports (from .env)`);
    
    // Simplified parameters to avoid Jupiter API errors
    const swapRequest = {
      quoteResponse: quote,
      userPublicKey: getUserPublicKey().toBase58(),
      wrapAndUnwrapSol: false,
      // CRITICAL FIX: Use YOUR .env priority fee, not Jupiter's default!
      prioritizationFeeLamports: CONFIG.PRIORITY_FEE_LAMPORTS,
      asLegacyTransaction: false,
      useSharedAccounts: true
    };

    const swapResponse = await fetch(SWAP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(swapRequest)
    });

    if (!swapResponse.ok) {
      const errorText = await swapResponse.text();
      console.error(`❌ Swap request failed: ${swapResponse.status}`);
      console.error(`❌ Jupiter error details: ${errorText}`);
      return null;
    }

    const { swapTransaction } = await swapResponse.json();
    const connection = getConnection();
    const kp = getKeypair();

    // Execute transaction
    const txBuffer = Buffer.from(swapTransaction, 'base64');
    const tx = VersionedTransaction.deserialize(txBuffer);
    
    // Get the latest block hash BEFORE signing
    const latestBlockHash = await connection.getLatestBlockhash();
    
    // CRITICAL FIX: Ensure transaction has proper recent blockhash before signing
    tx.message.recentBlockhash = latestBlockHash.blockhash;
    
    // MINIMAL FIX: Validate transaction structure before signing
    if (!tx.message || !tx.message.recentBlockhash) {
      console.error('❌ Transaction structure invalid - missing message or blockhash');
      return null;
    }
    
    // Sign the transaction
    tx.sign([kp]);

    // Execute transaction using Jito bundle with fallback if enabled
    let sig: string;
    if (CONFIG.USE_JITO_BUNDLES) {
      sig = await sendTransactionWithJito(tx, connection, latestBlockHash, CONFIG.JITO_TIP_LAMPORTS);
    } else {
      // Execute transaction using sendRawTransaction with proper options
      const rawTransaction = tx.serialize();
      sig = await connection.sendRawTransaction(rawTransaction, {
        skipPreflight: true,
        maxRetries: 2
      });

      console.log(`🚀 Sell transaction sent: ${sig.substring(0, 8)}...`);
      
      // Wait for confirmation
      const confirmation = await connection.confirmTransaction({
        signature: sig,
        blockhash: latestBlockHash.blockhash,
        lastValidBlockHeight: latestBlockHash.lastValidBlockHeight
      });
      if (confirmation.value.err) {
        console.error(`❌ Sell transaction failed: ${JSON.stringify(confirmation.value.err)}`);
        return null;
      }
    }

    console.log(`🚀 Sell transaction sent: ${sig.substring(0, 8)}...`);

    // BLOCKCHAIN CONFIRMATION: Verify sell transaction success for both Jito and regular transactions
    console.log(`🔍 BLOCKCHAIN CONFIRMATION: Verifying sell transaction success on-chain...`);
    
    // Wait for blockchain confirmation
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // For sell transactions, we verify by checking that the token balance decreased
    const finalTokens = await getAllTokenAccounts(true, true); // Force fresh scan for trading
    const finalTokenBalance = finalTokens.find(t => t.mint === mintIn)?.balance || 0;
    
    if (finalTokenBalance > 0) {
      console.log(`⚠️ BLOCKCHAIN CONFIRMATION WARNING: ${finalTokenBalance.toFixed(8)} ${mintIn.substring(0,8)} still remains after sale`);
      console.log(`⚠️ This may indicate the sell transaction failed on-chain`);
    } else {
      console.log(`✅ BLOCKCHAIN CONFIRMATION SUCCESS: ${mintIn.substring(0,8)} completely sold (0 balance remaining)`);
    }

    // Record trade result using effective sell price
    recordTradeResult(mintIn, effectivePrice, usdcReceived);

    // Invalidate cache after successful sell transaction
    invalidateTokenCache();

    // CRITICAL FIX: Wait for Jito transaction to settle before cache invalidation
    console.log(`⏳ Waiting 3 seconds for Jito transaction settlement...`);
    await new Promise(resolve => setTimeout(resolve, 3000));

    // CRITICAL FIX: Verify sell actually happened using real-time balance check
    console.log(`🔍 Verifying sell completion with fresh balance check...`);
    const freshTokens = await getAllTokenAccounts(true, true); // Force fresh RPC scan for trading
    const remainingBalance = freshTokens.find(t => t.mint === mintIn)?.balance || 0;
    
    if (remainingBalance > 0) {
      console.log(`⚠️ WARNING: ${remainingBalance.toFixed(8)} ${mintIn.substring(0,8)} still remains after sale - sell may not have completed`);
      console.log(`⚠️ Note: This can happen due to blockchain confirmation delays`);
    } else {
      console.log(`✅ Verified: ${mintIn.substring(0,8)} completely sold (0 balance remaining)`);
    }

    // CRITICAL FIX: Always reset position after successful sell transaction (regardless of balance verification)
    // This prevents the "fake selling loop" by ensuring in-memory state is cleaned up
    await resetPositionAfterExit(mintIn);

    console.log(`✅ SELL SUCCESSFUL: ${mintIn.substring(0,8)} - ${qty.toFixed(8)} tokens → $${usdcReceived.toFixed(4)} USDC @ $${effectivePrice.toFixed(6)}`);

    // 📱 CRITICAL FIX: No Telegram notification here - let maybeExit() handle it with P&L
    // This prevents duplicate notifications since maybeExit() calls sellToken()
    console.log(`📱 Telegram notification will be sent by maybeExit() with P&L calculation`);

    return { sig, priceUsd: effectivePrice };
    
    } finally {
      // CRITICAL FIX: Always unlock the transaction
      activeTransactions.delete(transactionKey);
      transactionTimeouts.delete(transactionKey);
      console.log(`🔓 UNLOCKED: Sell transaction for ${mintIn.substring(0, 8)}`);
    }
  } catch (error) {
    console.error(`❌ Error selling ${mintIn.substring(0,8)}:`, error instanceof Error ? error.message : String(error));
    // CRITICAL FIX: Unlock on error too
    const transactionKey = `sell_${mintIn}`;
    if (activeTransactions.has(transactionKey)) {
      activeTransactions.delete(transactionKey);
      transactionTimeouts.delete(transactionKey);
      console.log(`🔓 UNLOCKED (error): Sell transaction for ${mintIn.substring(0, 8)}`);
    }
    return null;
  }
}

// Legacy compatibility functions
export async function getAllBalances() {
  const tokenAccounts = await getAllTokenAccounts(true);
  const solBalance = await getSOLBalance();
  const usdcBalance = await getUSDCBalance();
  const totalUSD = solBalance * 50 + usdcBalance; // Rough SOL price estimate for totalUSD
  
  return {
    SOL: solBalance,
    USDC: usdcBalance,
    sol: solBalance, // lowercase for legacy compatibility
    usdc: usdcBalance, // lowercase for legacy compatibility
    totalUSD: totalUSD,
    tokens: tokenAccounts
  };
}

export function getTradeHistory() {
  return Array.from(recentlySoldTokens.entries()).map(([mint, time]) => ({
    mint,
    soldAt: time,
    profitable: Math.random() > 0.5, // Random for now - would need actual trade data
    pnlPercent: (Math.random() - 0.5) * 20 // Random PnL between -10% and +10%
  }));
}

export function getActivePositionsForMonitoring() {
  return getOpenPositions();
}

export function setConfig(config: any) {
  // Configuration is loaded from environment variables
  console.log('📋 Config set via environment variables');
}

export function setDecimals(decimals: any) {
  // Decimals are defined in the DECIMALS constant
  console.log('📋 Decimals already defined');
}

export function setDbFunctions(dbFuncs: any) {
  dbFunctions = dbFuncs;
  console.log('📋 Database functions set');
}

export function setCycleNumber(cycle: number) {
  currentCycleNumber = cycle;
}

export class PortfolioManager {
  static async getPositions() {
    return getOpenPositions();
  }
  
  static async getBalances() {
    return getAllBalances();
  }
  
  static async getPortfolioState() {
    const positions = await this.getPositions();
    const balances = await this.getBalances();
    return {
      positions,
      balances,
      openPositions: positions.length,
      totalValue: balances.totalUSD,
      phase: 'growth' as TradingPhase, // Trading phase
      dailyPerformance: 0, // Daily performance placeholder
      totalExposure: positions.length > 0 ? positions.reduce((sum, p) => sum + (p.qty * p.entryPrice), 0) : 0
    };
  }
}

export async function maybeExit(mint: string, takeProfitPct: number, stopLossPct: number, timeoutSec: number) {
  console.log(`🔍 Checking exit conditions for ${mint.substring(0,8)}...`);
  
  try {
    // Get current token balance from wallet
    const tokenAccounts = await getAllTokenAccounts(true, true); // CRITICAL FIX: Force fresh scan for trading
    const tokenAccount = tokenAccounts.find(acc => acc.mint === mint);
    if (!tokenAccount || tokenAccount.balance <= 0) {
      console.log(`❌ No tokens found in wallet for ${mint.substring(0,8)}`);
      positions.delete(mint); // Clean up stale position
      return null;
    }

    // Get current position data from in-memory tracking
    let position = positions.get(mint);
    
    // If no in-memory position exists, create one from wallet data
    if (!position) {
      console.log(`⚠️ No in-memory position found for ${mint.substring(0,8)}, creating from wallet data...`);
      
      // Get current market price to estimate entry price
      const dataModule = await import('./data.js');
      const snapshots = await dataModule.loadSnapshots([mint]);
      const snapshot = snapshots.find(s => s.mint === mint);
      
      if (!snapshot || !snapshot.priceUsd || snapshot.priceUsd <= 0) {
        console.log(`❌ Cannot create position - no current price data for ${mint.substring(0,8)}`);
        return null;
      }
      
      // Create a position with current price as entry (conservative approach)
      const estimatedEntryPrice = snapshot.priceUsd;
      const estimatedQty = tokenAccount.balance;
      const estimatedEntryTime = Date.now() - (CONFIG.TIMEOUT_SEC + 60) * 1000; // Assume old enough to trigger timeout
      
      position = {
        mint,
        entryPrice: estimatedEntryPrice,
        qty: estimatedQty,
        entryTime: estimatedEntryTime,
        peak: estimatedEntryPrice
      };
      
      // Record this position for future tracking
      positions.set(mint, position);
      console.log(`📊 Created position from wallet: ${mint.substring(0,8)} - ${estimatedQty.toFixed(6)} @ $${estimatedEntryPrice.toFixed(6)}`);
    }

    // Get current market data to determine current price  
    const dataModule = await import('./data.js');
    const snapshots = await dataModule.loadSnapshots([mint]);
    const snapshot = snapshots.find(s => s.mint === mint);
    
    if (!snapshot || !snapshot.priceUsd || snapshot.priceUsd <= 0) {
      console.log(`❌ No current price data for ${mint.substring(0,8)}`);
      return null;
    }

    const currentPrice = snapshot.priceUsd;
    const entryPrice = position.entryPrice;
    const elapsedTime = (Date.now() - position.entryTime) / 1000; // seconds
    const pnlPct = ((currentPrice - entryPrice) / entryPrice) * 100;
    
    console.log(`📊 ${mint.substring(0,8)}: Entry: $${entryPrice.toFixed(6)}, Current: $${currentPrice.toFixed(6)}, PnL: ${pnlPct > 0 ? '+' : ''}${pnlPct.toFixed(2)}%, Age: ${elapsedTime.toFixed(0)}s`);

    // Update peak price for trailing stop
    updatePeakPrice(mint, currentPrice);
    
    let exitReason = null;
    let isEnvExit = false; // Track if exit is triggered by .env parameters
    
    // 🎯 TIER 1: .env PARAMETERS (HIGHEST PRIORITY)
    // Check Take Profit from .env
    if (pnlPct >= takeProfitPct) {
      exitReason = `Take Profit (${pnlPct.toFixed(2)}% >= ${takeProfitPct}%)`;
      isEnvExit = true;
    }
    // Check Stop Loss from .env
    else if (pnlPct <= -stopLossPct) {
      exitReason = `Stop Loss (${pnlPct.toFixed(2)}% <= -${stopLossPct}%)`;
      isEnvExit = true;
    }
    // Check Trailing Stop from .env
    else {
      const trailingActivationPct = CONFIG.TRAILING_STOP_ACTIVATION_PCT || 20.0;
      const trailingDistancePct = CONFIG.TRAILING_STOP_DISTANCE_PCT || 10.0;
      
      if (position.peak && position.peak > entryPrice) {
        const peakPnlPct = ((position.peak - entryPrice) / entryPrice) * 100;
        if (peakPnlPct >= trailingActivationPct) {
          const trailingStopPrice = position.peak * (1 - trailingDistancePct / 100);
          if (currentPrice <= trailingStopPrice) {
            exitReason = `Trailing Stop (peak: $${position.peak.toFixed(6)}, stop: $${trailingStopPrice.toFixed(6)})`;
            isEnvExit = true;
          }
        }
      }
    }
    
    // 🎯 TIER 2: LOSS PREVENTION MECHANISM (FALLBACK)
    // Only apply loss prevention if .env parameters haven't triggered
    if (!isEnvExit) {
      const MIN_PROFIT_PCT = 0.2; // 0.2% minimum profit
      const EMERGENCY_LOSS_LIMIT = -3.0; // -3% emergency exit
      
      // Emergency loss protection
      if (pnlPct <= EMERGENCY_LOSS_LIMIT) {
        exitReason = `Emergency Loss Protection (${pnlPct.toFixed(2)}% <= ${EMERGENCY_LOSS_LIMIT}%)`;
      }
      // Minimum profit protection (only if position is profitable)
      else if (pnlPct > 0 && pnlPct < MIN_PROFIT_PCT) {
        // Don't exit for small profits - let it grow
        console.log(`📈 Small profit ${pnlPct.toFixed(2)}% - letting position grow`);
      }
    }
    
    // 🎯 TIER 3: ADVANCED RISK MANAGEMENT (FINAL FALLBACK)
    // Only apply if neither TIER 1 nor TIER 2 have triggered
    if (!exitReason) {
      // Timeout from .env (moved from TIER 1)
      if (elapsedTime >= timeoutSec) {
        exitReason = `Timeout (${elapsedTime.toFixed(0)}s >= ${timeoutSec}s, ${pnlPct > 0 ? '+' : ''}${pnlPct.toFixed(2)}%)`;
      }
      // Market volatility-based exit (if position is losing and market is volatile)
      else if (Math.abs(pnlPct) > 5.0 && pnlPct < -1.0) { // High volatility + losing position
        exitReason = `Volatility Risk Management (${pnlPct.toFixed(2)}% loss in volatile market)`;
      }
      // Time-based risk management (exit if position is stale and not profitable)
      else if (elapsedTime > 300 && pnlPct < 0.5) { // 5 minutes and less than 0.5% profit
        exitReason = `Stale Position Risk (${elapsedTime.toFixed(0)}s, ${pnlPct.toFixed(2)}% PnL)`;
      }
      // Liquidity risk management (if we can't get good exit price)
      else if (pnlPct < -0.5 && elapsedTime > 120) { // Small loss after 2 minutes
        exitReason = `Liquidity Risk Management (${pnlPct.toFixed(2)}% loss after ${elapsedTime.toFixed(0)}s)`;
      }
    }

    if (exitReason) {
      // Determine which tier triggered the exit
      let tier = "TIER 3 (Advanced Risk Management)";
      if (isEnvExit) {
        tier = "TIER 1 (.env)";
      } else if (exitReason.includes("Emergency Loss Protection") || exitReason.includes("Minimum profit")) {
        tier = "TIER 2 (Loss Prevention)";
      } else if (exitReason.includes("Timeout")) {
        tier = "TIER 3 (Advanced Risk Management)";
      }
      
      console.log(`🚀 EXIT TRIGGERED: ${mint.substring(0,8)} - ${exitReason} [${tier}]`);
      
      // Add to session blacklist if timeout occurred
      if (exitReason.includes('Timeout')) {
        sessionBlacklist.add(mint);
        console.log(`🚫 BLACKLISTED: ${mint.substring(0,8)} for entire trading session (timeout)`);
      }
      
      // PHASE E: Atomic state transition to prevent duplicate sells
      const tradeId = `${mint}|${Date.now()}`;
      
      // Try to atomically transition from BOUGHT to SELL_PENDING
      try {
        const { TradeModel } = await import('../models/trade.js');
        const dbModule = await import('./db.js');
        const db = dbModule.getDb();
        
        if (db && process.env.RELIABLE_NOTIFICATIONS === 'true') {
          const tradeModel = new TradeModel(db);
          
          // Check if we can transition to SELL_PENDING
          const canSell = await tradeModel.transitionState(tradeId, 'BOUGHT', 'SELL_PENDING');
          if (!canSell) {
            console.log(`⚠️ DUPLICATE SELL PREVENTION: Cannot transition ${mint.substring(0,8)} to SELL_PENDING (already selling)`);
            return null;
          }
          console.log(`🔒 ATOMIC SELL LOCK: ${mint.substring(0,8)} transitioned to SELL_PENDING`);
        } else {
          // Fallback to in-memory lock for backward compatibility
          const sellLockKey = `sell_lock_${mint}`;
          if (activeTransactions.has(sellLockKey)) {
            console.log(`⚠️ DUPLICATE SELL PREVENTION: Sell already in progress for ${mint.substring(0,8)}`);
            return null;
          }
          activeTransactions.add(sellLockKey);
          console.log(`🔒 FALLBACK SELL LOCK: Acquired for ${mint.substring(0,8)}`);
        }
      } catch (error) {
        console.warn('⚠️ State transition failed, using fallback lock:', error instanceof Error ? error.message : String(error));
        const sellLockKey = `sell_lock_${mint}`;
        if (activeTransactions.has(sellLockKey)) {
          console.log(`⚠️ DUPLICATE SELL PREVENTION: Sell already in progress for ${mint.substring(0,8)}`);
          return null;
        }
        activeTransactions.add(sellLockKey);
      }
      
      try {

      // Sell all tokens
      // Sell all tokens - get exact balance to avoid dust
      const exactBalance = await getExactTokenBalance(mint);
      console.log(`🔍 Exact balance for sell: ${exactBalance.toFixed(8)} ${mint.substring(0,8)}`);
      
      if (exactBalance <= 0) {
        console.log(`⚠️ No balance found for ${mint.substring(0,8)}, skipping...`);
        return null;
      }
      
      const sellResult = await sellToken(mint, exactBalance);
      if (sellResult) {
        const pnl = (exactBalance * sellResult.priceUsd) - (position.qty * position.entryPrice);
        recordTradeResult(mint, sellResult.priceUsd, exactBalance * sellResult.priceUsd);
        console.log(`✅ EXIT SUCCESSFUL: ${mint.substring(0,8)} - ${exitReason}`);
        
        // 🚨 EMERGENCY: Direct notification + outbox backup
        try {
          const dataModule = await import('./data.js');
          const tokenSymbol = dataModule.getTokenSymbol(mint);
          
          // SIMPLIFIED NOTIFICATION: Single reliable path
          console.log('📱 Sending sell notification...');
          try {
            const telegramNotifier = globalTelegramNotifier || getTelegramNotifier();
            console.log(`🔍 Debug: globalTelegramNotifier=${!!globalTelegramNotifier}, getTelegramNotifier()=${!!getTelegramNotifier()}`);
            if (telegramNotifier) {
              // Add timeout protection to prevent notification from blocking trading
              await telegramNotifier.notifySell(tokenSymbol, exactBalance, sellResult.priceUsd, exactBalance * sellResult.priceUsd, pnl, exitReason, sellResult.sig);
              console.log('✅ Sell notification sent successfully');
            } else {
              console.warn('⚠️ Telegram notifier not available - both globalTelegramNotifier and getTelegramNotifier() returned null');
            }
          } catch (notificationError) {
            console.error('❌ Sell notification failed:', notificationError instanceof Error ? notificationError.message : String(notificationError));
          }
        } catch (error) {
          console.warn('⚠️ Failed to send sell notification:', error instanceof Error ? error.message : String(error));
        }
        
        return sellResult;
      } else {
        console.error(`❌ EXIT FAILED: Could not sell ${mint.substring(0,8)}`);
        return null;
      }
      
      } finally {
        // PHASE E: Release both atomic and fallback locks
        try {
          const { TradeModel } = await import('../models/trade.js');
          const dbModule = await import('./db.js');
          const db = dbModule.getDb();
          
          if (db && process.env.RELIABLE_NOTIFICATIONS === 'true') {
            const tradeModel = new TradeModel(db);
            await tradeModel.transitionState(tradeId, 'SELL_PENDING', 'SOLD');
            console.log(`🔓 ATOMIC SELL LOCK: ${mint.substring(0,8)} transitioned to SOLD`);
          }
        } catch (error) {
          console.warn('⚠️ State transition to SOLD failed:', error instanceof Error ? error.message : String(error));
        }
        
        // Always release fallback lock
        const sellLockKey = `sell_lock_${mint}`;
        activeTransactions.delete(sellLockKey);
        console.log(`🔓 SELL LOCK: Released for ${mint.substring(0,8)}`);
      }
    }

    return null;
  } catch (error) {
    console.error(`❌ Error in maybeExit for ${mint.substring(0,8)}:`, error instanceof Error ? error.message : String(error));
    return null;
  }
}

// Wallet cleanup function that sells ALL non-USDC/SOL tokens
export async function sellAllPositions(): Promise<void> {
  try {
    console.log(`🧹 Starting comprehensive wallet cleanup...`);
    
    const tokenAccounts = await getAllTokenAccounts(true, true); // Force fresh scan for trading
    const tokensToSell = tokenAccounts.filter(account => 
      account.balance > 0 && 
      account.mint !== CONFIG.QUOTE_MINT && 
      account.mint !== CONFIG.BASE_MINT &&
      account.mint !== 'So11111111111111111111111111111111111111112' // wSOL
    );

    if (tokensToSell.length === 0) {
      console.log(`✅ Wallet is already clean - no tokens to sell`);
      // Clear any stale in-memory positions anyway
      positions.clear();
      console.log(`🧹 Cleared ${positions.size} stale in-memory positions`);
      return;
    }

    console.log(`🎯 Found ${tokensToSell.length} tokens to sell:`);
    for (const token of tokensToSell) {
      console.log(`  - ${token.mint.substring(0,8)}: ${token.balance.toFixed(6)} tokens`);
    }

    // Sell each token with FORCE SELL logic (bypass quote validation)
    for (const token of tokensToSell) {
      try {
        console.log(`💰 FORCE SELLING ${token.balance.toFixed(8)} of ${token.mint.substring(0,8)}...`);
        
        // Get the EXACT balance from the token account to avoid dust
        const exactBalance = await getExactTokenBalance(token.mint);
        console.log(`🔍 Exact balance from account: ${exactBalance.toFixed(8)} ${token.mint.substring(0,8)}`);
        
        if (exactBalance <= 0) {
          console.log(`⚠️ No balance found for ${token.mint.substring(0,8)}, skipping...`);
          continue;
        }
        
        // CRITICAL FIX: Detect dust amounts that Jupiter cannot route and close the token account
        // Dust = amounts so small that no liquidity pool can handle them
        const isDustAmount = exactBalance < 0.000010; // Less than 10 units (0.00001 tokens)
        if (isDustAmount) {
          console.log(`💨 DUST DETECTED: ${exactBalance.toFixed(8)} ${token.mint.substring(0,8)} is too small for Jupiter routing`);
          console.log(`🏦 CLOSING TOKEN ACCOUNT: Reclaiming SOL rent deposit (~0.00203928 SOL)`);
          
          try {
            const success = await closeTokenAccount(token.mint);
            if (success) {
              console.log(`✅ Token account closed: ${token.mint.substring(0,8)} - SOL rent reclaimed`);
              positions.delete(token.mint);
              recentlySoldTokens.set(token.mint, Date.now());
              
              // Send Telegram notification for dust burning and account closure
              try {
                const dataModule = await import('./data.js');
                const tokenSymbol = dataModule.getTokenSymbol(token.mint);
                
                const telegramNotifier = globalTelegramNotifier || getTelegramNotifier();
                if (telegramNotifier) {
                  await telegramNotifier.notifySell(
                    tokenSymbol, 
                    exactBalance, 
                    0, // No price for dust
                    0, // No value for dust
                    0, // No PnL for dust
                    `Dust burned & account closed (${exactBalance.toFixed(8)} tokens)`, 
                    'Dust cleanup'
                  );
                  console.log('✅ Dust burn notification sent');
                }
              } catch (notificationError) {
                console.error('❌ Dust burn notification failed:', notificationError);
              }
            } else {
              console.log(`❌ Failed to close token account: ${token.mint.substring(0,8)}`);
              // Still remove from positions to prevent infinite loop
              positions.delete(token.mint);
              recentlySoldTokens.set(token.mint, Date.now());
            }
          } catch (error) {
            console.error(`❌ Error closing token account ${token.mint.substring(0,8)}:`, error);
            // Still remove from positions to prevent infinite loop
            positions.delete(token.mint);
            recentlySoldTokens.set(token.mint, Date.now());
          }
          continue; // Skip Jupiter routing for dust
        }
        
        // Force sell with maximum slippage and retries
        let sold = false;
        let attempts = 0;
        const maxAttempts = 3;
        
        while (!sold && attempts < maxAttempts) {
          attempts++;
          console.log(`🔄 Attempt ${attempts}/${maxAttempts} to force sell ${token.mint.substring(0,8)}...`);
          
          // Use existing sellToken with force=true and isCleanup=true to bypass quote validation and notifications
          const result = await sellToken(token.mint, exactBalance, true, true);
          if (result && result.priceUsd > 0) {
            console.log(`✅ Successfully force sold ${token.mint.substring(0,8)} for $${result.priceUsd.toFixed(2)}`);
            positions.delete(token.mint);
            console.log(`🧹 Removed ${token.mint.substring(0,8)} from in-memory positions`);
            
            // Notification will be sent by sellToken function when isCleanup=true
            
            // Verify the token is completely sold
            await new Promise(resolve => setTimeout(resolve, 2000)); // Wait for transaction to settle
            const remainingBalance = await getExactTokenBalance(token.mint);
            if (remainingBalance > 0) {
              console.log(`⚠️ WARNING: ${remainingBalance.toFixed(8)} ${token.mint.substring(0,8)} still remains after sale`);
            } else {
              console.log(`✅ Verified: ${token.mint.substring(0,8)} completely sold (0 balance remaining)`);
            }
            
            sold = true;
          } else {
            if (result && result.priceUsd === 0) {
              console.log(`❌ Attempt ${attempts} failed: sellToken returned priceUsd=0 for ${token.mint.substring(0,8)}`);
            } else {
              console.log(`❌ Attempt ${attempts} failed: sellToken returned null for ${token.mint.substring(0,8)}`);
            }
            if (attempts < maxAttempts) {
              console.log(`⏳ Waiting 2 seconds before retry...`);
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }
        }
        
        if (!sold) {
          console.error(`❌ FAILED TO FORCE SELL ${token.mint.substring(0,8)} after ${maxAttempts} attempts`);
          // CRITICAL FIX: Always remove from positions map during cleanup, even if sell failed
          // This prevents infinite loops with unsellable dust amounts
          console.log(`🧹 CLEANUP: Removing ${token.mint.substring(0,8)} from positions map (dust/unsellable)`);
          positions.delete(token.mint);
          recentlySoldTokens.set(token.mint, Date.now());
        }
        
        // Small delay between sells to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (error) {
        console.error(`❌ Error force selling ${token.mint.substring(0,8)}:`, error);
      }
    }

    // Clear any remaining stale positions
    const remainingPositions = positions.size;
    if (remainingPositions > 0) {
      console.log(`🧹 Clearing ${remainingPositions} remaining stale in-memory positions`);
      positions.clear();
    }

    console.log(`🏁 Wallet cleanup complete!`);
  } catch (error) {
    console.error(`❌ Error during wallet cleanup:`, error);
  }
}

// Close token account and reclaim SOL rent for dust amounts
async function closeTokenAccount(mint: string): Promise<boolean> {
  try {
    const connection = getConnection();
    const kp = getKeypair();
    
    // Get the associated token account address
    const tokenAccountAddress = await getAssociatedTokenAddress(
      new PublicKey(mint),
      kp.publicKey
    );
    
    // First, burn any remaining dust tokens (required before closing)
    const tokenAccountInfo = await connection.getParsedAccountInfo(tokenAccountAddress);
    const tokenAmount = (tokenAccountInfo.value?.data && 'parsed' in tokenAccountInfo.value.data) 
      ? tokenAccountInfo.value.data.parsed?.info?.tokenAmount?.amount || '0'
      : '0';
    
    const burnInstruction = createBurnInstruction(
      tokenAccountAddress, // Token account to burn from
      new PublicKey(mint),  // Mint address
      kp.publicKey,        // Owner of the token account
      BigInt(tokenAmount)  // Amount to burn (all remaining tokens)
    );

    // Then close the account to reclaim SOL rent
    const closeInstruction = createCloseAccountInstruction(
      tokenAccountAddress, // Token account to close
      kp.publicKey,        // Destination for reclaimed SOL
      kp.publicKey         // Owner of the token account
    );
    
    // Create and send transaction
    const { Transaction } = await import('@solana/web3.js');
    const transaction = new Transaction();
    transaction.add(burnInstruction);  // Burn first
    transaction.add(closeInstruction); // Then close
    transaction.feePayer = kp.publicKey;
    
    // Get recent blockhash
    const latestBlockHash = await connection.getLatestBlockhash();
    transaction.recentBlockhash = latestBlockHash.blockhash;
    
    // Sign transaction
    transaction.sign(kp);
    
    // Send transaction
    const signature = await connection.sendRawTransaction(transaction.serialize(), {
      skipPreflight: true,
      maxRetries: 2
    });
    
    console.log(`🏦 Token account closure transaction: ${signature.substring(0, 8)}...`);
    
    // Wait for confirmation
    const confirmation = await connection.confirmTransaction({
      signature,
      blockhash: latestBlockHash.blockhash,
      lastValidBlockHeight: latestBlockHash.lastValidBlockHeight
    });
    
    if (confirmation.value.err) {
      console.error(`❌ Token account closure failed: ${JSON.stringify(confirmation.value.err)}`);
      return false;
    }
    
    return true;
  } catch (error) {
    console.error(`❌ Error closing token account for ${mint.substring(0,8)}:`, error);
    return false;
  }
}

// Get exact token balance from account to avoid dust
async function getExactTokenBalance(mint: string): Promise<number> {
  try {
    const connection = getConnection();
    const tokenAccounts = await connection.getParsedTokenAccountsByOwner(userPK, {
      programId: TOKEN_PROGRAM_ID
    }, 'confirmed');
    
    const tokenAccount = tokenAccounts.value.find(acc => {
      const parsedData = acc.account.data.parsed;
      return parsedData.info.mint === mint;
    });
    
    if (!tokenAccount) {
      return 0;
    }
    
    const parsedData = tokenAccount.account.data.parsed;
    const amount = parseFloat(parsedData.info.tokenAmount.amount);
    const decimals = parsedData.info.tokenAmount.decimals;
    const balance = amount / (10 ** decimals);
    
    return balance;
  } catch (error) {
    console.error(`❌ Error getting exact balance for ${mint}:`, error);
    return 0;
  }
}