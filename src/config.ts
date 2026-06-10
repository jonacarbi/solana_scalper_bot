import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

function parsePrivateKey(): number[] {
  const privateKeyEnv = process.env.PRIVATE_KEY;
  if (!privateKeyEnv) {
    console.error('PRIVATE_KEY environment variable is required');
    console.error('Please set it to a JSON array of numbers, e.g., [1,2,3,...,64]');
    process.exit(1);
  }
  
  try {
    const parsed = JSON.parse(privateKeyEnv);
    if (!Array.isArray(parsed) || parsed.length !== 64) {
      throw new Error('Private key must be an array of 64 numbers');
    }
    return parsed as number[];
  } catch (error) {
    console.error('Error parsing PRIVATE_KEY:', error);
    console.error('PRIVATE_KEY must be a valid JSON array of 64 numbers');
    process.exit(1);
  }
}

function parseTokens(): string[] {
  try {
    // Read tokens from token_code.txt file (one per line, cleaner than .env)
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const tokensFile = path.join(__dirname, '../token_code.txt');
    
    if (!fs.existsSync(tokensFile)) {
      console.warn('⚠️  token_code.txt file not found, falling back to .env TOKENS');
      
      // Fallback to .env if tokens.txt doesn't exist
      const tokensEnv = process.env.TOKENS;
      if (!tokensEnv) {
        return [];
      }
      const parsed = JSON.parse(tokensEnv);
      if (!Array.isArray(parsed)) {
        throw new Error('TOKENS must be an array');
      }
      return parsed as string[];
    }
    
    // Read from tokens.txt file
    const content = fs.readFileSync(tokensFile, 'utf-8');
    const tokens = content
      .split('\n')
      .map((line: string) => line.trim())
      .filter((line: string) => line.length > 0 && !line.startsWith('#')); // Filter empty lines and comments
    
    console.log(`📂 Loaded ${tokens.length} tokens from token_code.txt`);
    return tokens;
    
  } catch (error) {
    console.error('Error loading tokens:', error);
    console.error('Make sure token_code.txt exists and contains one token mint per line');
    return [];
  }
}

export const CONFIG = {
  RPC_URL: process.env.RPC_URL || 'https://api.mainnet-beta.solana.com',
  PRIVATE_KEY: parsePrivateKey(),
  PUBLIC_KEY: process.env.PUBLIC_KEY || '',
  BASE_MINT: process.env.BASE_MINT || 'So11111111111111111111111111111111111111112', // wSOL
  QUOTE_MINT: process.env.QUOTE_MINT || 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  TOKENS: parseTokens(),

  // Trading config - RESPECT .env values, minimal fallback only
  POSITION_USDC: Number(process.env.POSITION_USDC) || 1.0,
  MAX_OPEN_POSITIONS: Number(process.env.MAX_OPEN_POSITIONS) || 1,
  SLIPPAGE_BPS: Number(process.env.SLIPPAGE_BPS) || 50,
  TAKE_PROFIT_PCT: Number(process.env.TAKE_PROFIT_PCT) || 15.0,
  STOP_LOSS_PCT: Number(process.env.STOP_LOSS_PCT) || 7.2,
  TIMEOUT_SEC: Number(process.env.TIMEOUT_SEC) || 20,

  POLL_INTERVAL_MS: Number(process.env.POLL_INTERVAL_MS) || 18000,
  LOOKBACK_MIN: Number(process.env.LOOKBACK_MIN) || 5,
  MAX_TOKENS_PER_SCAN: Number(process.env.MAX_TOKENS_PER_SCAN) || 25,

  // Strategy thresholds - RESPECT .env values
  PRICE_CHANGE_5M_STRONG: Number(process.env.PRICE_CHANGE_5M_STRONG) || 10.0,
  PRICE_CHANGE_5M_MEDIUM: Number(process.env.PRICE_CHANGE_5M_MEDIUM) || 5.0,
  PRICE_CHANGE_5M_WEAK: Number(process.env.PRICE_CHANGE_5M_WEAK) || 2.0,
  VOL_SPIKE_STRONG: Number(process.env.VOL_SPIKE_STRONG) || 300.0,
  VOL_SPIKE_MEDIUM: Number(process.env.VOL_SPIKE_MEDIUM) || 150.0,
  VOL_SPIKE_WEAK: Number(process.env.VOL_SPIKE_WEAK) || 50.0,
  MIN_LIQUIDITY_USD: Number(process.env.MIN_LIQUIDITY_USD) || 50, // YOUR .env controls this
  MAX_LIQUIDITY_USD: Number(process.env.MAX_LIQUIDITY_USD) || 10000000,
  MIN_TRADES_5M: Number(process.env.MIN_TRADES_5M) || 5, // YOUR .env controls this

  // Fee parameters - RESPECT .env values
  PRIORITY_FEE_LAMPORTS: Number(process.env.PRIORITY_FEE_LAMPORTS) || 200, // Use exact .env value or default to 1000 lamports
  
  // SOL protection - configurable via .env
  MINIMUM_SOL_BALANCE: Number(process.env.MINIMUM_SOL_BALANCE) || 0.003,
  LOW_SOL_WARNING: Number(process.env.LOW_SOL_WARNING) || 0.005,
  
  // USDC protection - configurable via .env
  MINIMUM_USDC_BALANCE: Number(process.env.MINIMUM_USDC_BALANCE) || 0,
  LOW_USDC_WARNING: Number(process.env.LOW_USDC_WARNING) || 1.0,

  // Trailing stop parameters
  TRAILING_STOP_ACTIVATION_PCT: Number(process.env.TRAILING_STOP_ACTIVATION_PCT) || 20.0,
  TRAILING_STOP_DISTANCE_PCT: Number(process.env.TRAILING_STOP_DISTANCE_PCT) || 10.0,

  // TIER 2: Loss Prevention parameters
  EMERGENCY_LOSS_LIMIT_PCT: Number(process.env.EMERGENCY_LOSS_LIMIT_PCT) || -3.0,
  MIN_PROFIT_PCT: Number(process.env.MIN_PROFIT_PCT) || 0.2,

  BIRDEYE_API_KEY: process.env.BIRDEYE_API_KEY || '',
  
  // QuickNode API Configuration
  QUICKNODE_API: process.env.QUICKNODE_API || '',
  
  // Telegram Notifications (Optional)
  TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || '',
  TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || '',
  
  // Jito Bundle Configuration
  USE_JITO_BUNDLES: process.env.USE_JITO_BUNDLES === 'true',
  JITO_TIP_LAMPORTS: Number(process.env.JITO_TIP_LAMPORTS) || 0,
  
  // Slippage retry configuration for force selling
  SLIPPAGE_RETRY_1_BPS: Number(process.env.SLIPPAGE_RETRY_1_BPS) || 1000, // 10% slippage for first retry
  SLIPPAGE_RETRY_2_BPS: Number(process.env.SLIPPAGE_RETRY_2_BPS) || 5000  // 50% slippage for second retry
};



// quick decimals map (update as needed)
export const DECIMALS: Record<string, number> = {
  [CONFIG.QUOTE_MINT]: 6, // USDC
  [CONFIG.BASE_MINT]: 9,  // wSOL
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw': 5, // BONK
  // Add more known mints here
};