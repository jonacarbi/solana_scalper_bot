#!/usr/bin/env node
/**
 * Real-time monitoring dashboard for Solana Scalper Bot
 * Tracks P&L, positions, and performance metrics
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { Connection, PublicKey } from '@solana/web3.js';
import { getAssociatedTokenAddress } from '@solana/spl-token';
import 'dotenv/config';
import { monitor } from './dist/src/monitor-visual.js';
import { CONFIG } from './dist/src/config.js';

// Import colors for direct access
const colors = {
  brightGreen: '\x1b[92m',
  brightRed: '\x1b[91m',
  reset: '\x1b[0m'
};

const db = new Database('trades.db');

// Setup Solana connection and wallet
const RPC_URL = process.env.RPC_URL || 'https://api.mainnet-beta.solana.com';
const PUBLIC_KEY = process.env.PUBLIC_KEY;
const QUOTE_MINT = process.env.QUOTE_MINT || 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'; // USDC
const BASE_MINT = process.env.BASE_MINT || 'So11111111111111111111111111111111111111112'; // SOL

const connection = new Connection(RPC_URL, { commitment: 'confirmed' });
const userPK = new PublicKey(PUBLIC_KEY);

// Initialize starting balance on first run
let startingBalance = null;

function getStartingBalance() {
  if (startingBalance === null) {
    // Try to get from database first
    try {
      const result = db.prepare('SELECT value FROM metadata WHERE key = ?').get('starting_balance');
      if (result) {
        startingBalance = parseFloat(result.value);
      }
    } catch (error) {
      // Table doesn't exist yet, will create it below
    }
  }
  return startingBalance;
}

function setStartingBalance(balance) {
  startingBalance = balance;
  // Store in database for persistence
  try {
    db.exec('CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT)');
    db.prepare('INSERT OR REPLACE INTO metadata (key, value) VALUES (?, ?)').run('starting_balance', balance.toString());
  } catch (error) {
    console.log(monitor.security.warning('Could not save starting balance to database', 'MEDIUM'));
  }
}

// Real-time balance functions (same as in executor.ts)
async function getTokenBalance(mint) {
  try {
    if (mint === BASE_MINT) {
      // SOL balance
      const balance = await connection.getBalance(userPK);
      return balance / 1e9; // Convert lamports to SOL
    } else {
      // SPL Token balance
      const tokenAccount = await getAssociatedTokenAddress(new PublicKey(mint), userPK);
      const accountInfo = await connection.getTokenAccountBalance(tokenAccount);
      return parseFloat(accountInfo.value.amount) / (10 ** accountInfo.value.decimals);
    }
  } catch (error) {
    return 0;
  }
}

async function getRealBalances() {
  const [sol, usdc] = await Promise.all([
    getTokenBalance(BASE_MINT),
    getTokenBalance(QUOTE_MINT)
  ]);

  // Get real-time SOL price from CoinGecko API
  let solPriceUSD = 100; // Default fallback
  try {
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
    const data = await response.json();
    if (data.solana && data.solana.usd) {
      solPriceUSD = data.solana.usd;
      console.log(monitor.info(`Real-time SOL price: ${monitor.currency(solPriceUSD, false)}`));
    }
  } catch (error) {
    console.log(monitor.security.warning(`Could not fetch SOL price, using fallback: ${monitor.currency(solPriceUSD, false)}`, 'LOW'));
  }

  const totalUSD = (sol * solPriceUSD) + usdc;

  return { sol, usdc, totalUSD };
}

function getTradeStats() {
  // Get all trades
  const trades = db.prepare(`
    SELECT * FROM trades
    ORDER BY ts DESC
  `).all();

  // Get open positions
  const positions = db.prepare(`
    SELECT * FROM positions
  `).all();

  // Debug logging with enhanced visuals
  console.log(monitor.dim(`📊 DEBUG: Found ${trades.length} total trades in database`));
  console.log(monitor.dim(`📊 DEBUG: Found ${positions.length} open positions`));

  if (trades.length > 0) {
    const latestTrade = trades[0];
    const sideColor = latestTrade.side === 'BUY' ? colors.brightGreen : colors.brightRed;
    console.log(monitor.dim(`📊 DEBUG: Latest trade: ${sideColor}${latestTrade.side}${colors.reset} ${latestTrade.mint.substring(0,8)} ${monitor.currency(latestTrade.usdc_value, false)}`));
  }

  // Calculate P&L
  let totalInvested = 0;
  let totalRealized = 0;
  let totalFees = 0;
  
  const completedTrades = {};
  
  for (const trade of trades) {
    if (trade.side === 'BUY') {
      totalInvested += trade.usdc_value;
      completedTrades[trade.mint] = { buy: trade };
    } else if (trade.side === 'SELL') {
      totalRealized += trade.usdc_value;
      if (completedTrades[trade.mint]) {
        completedTrades[trade.mint].sell = trade;
      }
    }
  }

  // Calculate realized P&L
  let realizedPnl = 0;
  let winCount = 0;
  let lossCount = 0;
  const pnlPerTrade = [];

  for (const [mint, tradePair] of Object.entries(completedTrades)) {
    if (tradePair.buy && tradePair.sell) {
      const pnl = tradePair.sell.usdc_value - tradePair.buy.usdc_value;
      const pnlPct = (pnl / tradePair.buy.usdc_value) * 100;
      realizedPnl += pnl;
      pnlPerTrade.push({ mint, pnl, pnlPct, holdTime: tradePair.sell.ts - tradePair.buy.ts });
      
      if (pnl > 0) winCount++;
      else lossCount++;
    }
  }

  // Current portfolio value (unrealized)
  let unrealizedValue = 0;
  let openPositionValue = 0;

  // Calculate actual open position value from database
  for (const position of positions) {
    openPositionValue += position.buy_price * position.qty;
  }

  console.log(monitor.dim(`📊 DEBUG: Calculated open position value: ${monitor.currency(openPositionValue, false)} from ${positions.length} positions`));

  const winRate = winCount + lossCount > 0 ? (winCount / (winCount + lossCount)) * 100 : 0;
  const avgPnlPct = pnlPerTrade.length > 0 ? pnlPerTrade.reduce((a,b) => a + b.pnlPct, 0) / pnlPerTrade.length : 0;

  // Calculate total P&L (realized + unrealized)
  const totalPnl = realizedPnl + (openPositionValue - totalInvested);

  // Debug completed trades
  if (pnlPerTrade.length === 0) {
    console.log(monitor.dim('📊 DEBUG: No completed trades (BUY+SELL pairs) found'));
  } else {
    console.log(monitor.dim(`📊 DEBUG: ${pnlPerTrade.length} completed trades, realized P&L: ${monitor.currency(realizedPnl, false)}`));
  }

  return {
    totalTrades: trades.length,
    openPositions: positions.length,
    totalInvested,
    totalRealized,
    realizedPnl,
    unrealizedValue: openPositionValue,
    totalValue: totalRealized + openPositionValue,
    netPnl: totalPnl, // Show total P&L instead of just realized
    winRate: winRate > 0 ? winRate : (trades.length > 0 ? 'Calculating...' : 0), // Better handling of no trades
    winCount,
    lossCount,
    avgPnlPct,
    recentTrades: pnlPerTrade.slice(0, 10)
  };
}

async function displayDashboard() {
  console.clear();
  console.log(monitor.header('🤖 SOLANA SCALPER BOT - LIVE DASHBOARD 🤖', 80));

  const stats = getTradeStats();

  // Get real on-chain balances
  let realBalances;
  try {
    realBalances = await getRealBalances();
  } catch (error) {
    realBalances = { sol: 0, usdc: 0, totalUSD: 0 };
    console.log(monitor.security.warning('Could not fetch real-time balances', 'MEDIUM'));
  }

  const currentBalance = realBalances.totalUSD;

  // Initialize starting balance if not set
  if (getStartingBalance() === null && currentBalance > 0) {
    setStartingBalance(currentBalance);
    console.log(monitor.security.success(`Starting balance initialized: ${monitor.currency(currentBalance, false)}`));
  }

  const startingBalance = getStartingBalance() || currentBalance;
  const totalPnl = currentBalance - startingBalance;
  const totalPnlPct = startingBalance > 0 ? (totalPnl / startingBalance) * 100 : 0;

  const progressToGoal = (currentBalance / 2000) * 100; // Goal: $2000
  
  console.log(monitor.section('💰 PORTFOLIO OVERVIEW', 80));
  console.log(monitor.portfolio.balance('SOL Balance:', realBalances.sol, 'SOL'));
  console.log(monitor.portfolio.balance('USDC Balance:', realBalances.usdc, 'USD'));
  console.log(monitor.portfolio.balance('Total Balance:', currentBalance, 'USD'));
  console.log(monitor.portfolio.pnl('Trading P&L:', totalPnl, totalPnlPct));
  console.log(monitor.portfolio.balance('Starting Balance:', startingBalance, 'USD'));
  console.log(monitor.portfolio.balance('Open Positions:', stats.openPositions, 'count'));
  
  // Beautiful progress bar to goal
  console.log(`\n${monitor.dim('Goal Progress:')} ${monitor.progressBar(currentBalance, 2000, 30)} ${monitor.percentage(progressToGoal)} to $2000`);

  console.log(monitor.section('📊 TRADING STATISTICS', 80));
  console.log(monitor.trading.performance('Total Trades:', stats.totalTrades));
  console.log(monitor.trading.performance('Completed:', stats.winCount + stats.lossCount));
  console.log(monitor.trading.performance('Win Rate:', typeof stats.winRate === 'number' ? stats.winRate : 0, true));
  console.log(`${monitor.dim('Wins/Losses:'.padEnd(15))}${colors.reset} ${monitor.positive(`${stats.winCount}W`)} / ${monitor.negative(`${stats.lossCount}L`)}`);
  console.log(monitor.trading.performance('Avg P&L/Trade:', stats.avgPnlPct, true));
  
  console.log(monitor.section('🎯 PERFORMANCE TARGETS', 80));
  const dailyTarget = currentBalance > 0 ? ((2000/currentBalance)**(1/7) - 1) * 100 : 0; // 7-day compound target
  console.log(monitor.trading.performance('Daily Target:', dailyTarget, true));
  const toGoal = currentBalance > 0 ? (((2000/currentBalance) - 1) * 100) : 0;
  console.log(monitor.trading.performance('To Goal:', toGoal, true));
  
  if (stats.recentTrades.length > 0) {
    console.log(monitor.section('📈 RECENT TRADES', 80));
    
    // Create beautiful table for recent trades
    const columns = ['Mint', 'P&L', 'P&L%', 'Hold Time'];
    const widths = [12, 12, 10, 12];
    
    console.log(monitor.table.header(columns, widths));
    
    for (const trade of stats.recentTrades.slice(0, 5)) {
      const holdTimeMin = Math.round(trade.holdTime / 60000);
      const pnlColor = trade.pnl > 0 ? colors.brightGreen : colors.brightRed;
      const pnlPctColor = trade.pnlPct > 0 ? colors.brightGreen : colors.brightRed;
      
      const rowData = [
        trade.mint.substring(0,8),
        `${trade.pnl > 0 ? '+' : ''}$${trade.pnl.toFixed(2)}`,
        `${trade.pnlPct > 0 ? '+' : ''}${trade.pnlPct.toFixed(1)}%`,
        `${holdTimeMin}min`
      ];
      
      const rowColors = [colors.brightWhite, pnlColor, pnlPctColor, colors.brightCyan];
      console.log(monitor.table.row(rowData, widths, rowColors));
    }
    
    console.log(monitor.table.footer(widths));
  }
  
  console.log(monitor.section('⚡ SYSTEM STATUS', 80));
  console.log(monitor.system.status('Bot Running', 'ONLINE'));
  console.log(monitor.system.status('Database', 'ONLINE'));
  console.log(`Last Update:      ${monitor.system.timestamp()}`);
  
  // Risk warnings with enhanced visuals - using CONFIG values
  console.log(monitor.section('🛡️ RISK MONITORING', 80));
  let hasWarnings = false;
  
  // USDC balance check using CONFIG values
  if (realBalances.usdc < CONFIG.LOW_USDC_WARNING) {
    const warningLevel = realBalances.usdc < CONFIG.MINIMUM_USDC_BALANCE ? 'CRITICAL' : 'HIGH';
    console.log(monitor.security.warning(`Low USDC balance! Have $${realBalances.usdc.toFixed(2)}, need $${CONFIG.LOW_USDC_WARNING} for trading.`, warningLevel));
    hasWarnings = true;
  }
  
  // SOL balance check using CONFIG values
  if (realBalances.sol < CONFIG.LOW_SOL_WARNING) {
    const warningLevel = realBalances.sol < CONFIG.MINIMUM_SOL_BALANCE ? 'CRITICAL' : 'HIGH';
    console.log(monitor.security.warning(`Low SOL balance! Have ${realBalances.sol.toFixed(4)} SOL, need ${CONFIG.LOW_SOL_WARNING} SOL for transaction fees.`, warningLevel));
    hasWarnings = true;
  }
  
  // Win rate check
  if (stats.winRate < 40 && stats.totalTrades > 10) {
    console.log(monitor.security.warning('Low win rate. Review strategy parameters.', 'MEDIUM'));
    hasWarnings = true;
  }
  
  if (!hasWarnings) {
    console.log(monitor.security.success('All systems operating within normal parameters'));
  }
  
  console.log(monitor.footer(80));
  console.log(`${monitor.dim('Press Ctrl+C to exit monitor')}`);
}

// Run dashboard
if (process.argv.includes('--once')) {
  displayDashboard();
} else {
  console.log(monitor.header('🚀 SOLANA SCALPER BOT MONITOR', 80));
  console.log(monitor.info('Starting real-time monitoring dashboard...'));
  console.log(monitor.dim('Updates every 10 seconds | Press Ctrl+C to exit\n'));
  displayDashboard();
  setInterval(displayDashboard, 10000); // Update every 10 seconds
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log(`\n${monitor.security.success('Monitor stopped gracefully')}`);
  console.log(monitor.dim('Thank you for using Solana Scalper Bot Monitor!'));
  process.exit(0);
});

