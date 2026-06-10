import { getAllBalances, getTradeHistory, getActivePositionsForMonitoring, getAllTokenAccounts } from './executor.js';
import { RiskManager, TradingPhase } from './strategy.js';
import { Connection, PublicKey } from '@solana/web3.js';
import { getAssociatedTokenAddress, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { monitor } from './monitor-visual.js';
import { CONFIG } from './config.js';

// Simplified balance fetching using Helius RPC directly
async function getAccurateBalances(): Promise<{ usdc: number; sol: number; totalUSD: number }> {
  try {
    // CRITICAL FIX: Use existing getAllBalances() which handles cache invalidation properly
    console.log(`📱 TELEGRAM: Fetching real-time wallet balances...`);
    return await getAllBalances();
  } catch (error) {
    console.error('❌ Error fetching balances via direct RPC:', error);
    console.log('📱 TELEGRAM: Falling back to getAllBalances...');
    // Fallback to existing method
    return await getAllBalances();
  }
}

// Monitoring System (merged from monitoring.ts)
export interface PerformanceMetrics {
  currentValue: number;
  startValue: number;
  totalReturn: number;
  dailyReturn: number;
  weeklyReturn: number;
  winRate: number;
  totalTrades: number;
  avgTradeReturn: number;
  maxDrawdown: number;
  sharpeRatio: number;
  phase: TradingPhase;
  timeToTarget: string;
}

export interface RealTimeStats {
  timestamp: string;
  accountValue: number;
  phase: TradingPhase;
  openPositions: number;
  dailyPnL: number;
  weeklyPnL: number;
  riskMetrics: {
    canTrade: boolean;
    maxPositionSize: number;
    currentExposure: number;
    stopLossLevel: number;
  };
  performance: {
    totalReturn: number;
    winRate: number;
    sharpeRatio: number;
  };
}

export class MonitoringSystem {
  private startValue: number = 0; // Will be set at startup
  private startTime: number = Date.now();
  private dailyStats: Map<string, number> = new Map();
  private initialized: boolean = false;

  constructor(private riskManager: RiskManager) {}

  // Initialize with actual starting balance
  async initialize(): Promise<void> {
    if (this.initialized) return;

    const balances = await getAllBalances();
    this.startValue = balances.totalUSD;
    this.startTime = Date.now();
    this.initialized = true;

    console.log(monitor.security.success(`Monitor initialized: Start value = ${monitor.currency(this.startValue, false)}, Time = ${monitor.dim(new Date(this.startTime).toISOString())}`));
  }

  async getCurrentStats(): Promise<RealTimeStats> {
    const balances = await getAllBalances();
    const riskMetrics = await this.riskManager.getCurrentRiskMetrics();
    const performance = this.calculatePerformance(balances.totalUSD);
    
    // Get ACTUAL wallet positions for accurate monitoring
    const actualPositions = await getAllTokenAccounts();
    const realOpenPositions = actualPositions.filter(acc => 
      acc.mint !== 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' && // USDC
      acc.mint !== 'So11111111111111111111111111111111111111112' && // SOL
      acc.balance > 0
    ).length;

    return {
      timestamp: new Date().toISOString(),
      accountValue: balances.totalUSD,
      phase: 'growth' as TradingPhase, // Default phase
      openPositions: realOpenPositions, // Use ACTUAL positions, not cached
      dailyPnL: 0, // Placeholder
      weeklyPnL: this.calculateWeeklyReturn(balances.totalUSD),
      riskMetrics: {
        canTrade: riskMetrics.canTrade,
        maxPositionSize: riskMetrics.maxPositionSize,
        currentExposure: realOpenPositions * 100, // Simple calculation
        stopLossLevel: riskMetrics.stopLossPercent
      },
      performance: {
        totalReturn: performance.totalReturn,
        winRate: performance.winRate,
        sharpeRatio: performance.sharpeRatio
      }
    };
  }

  async displayDashboard(): Promise<void> {
    const stats = await this.getCurrentStats();
    const balances = await getAllBalances();
    
    // Get ALL actual positions for detailed monitoring
    const actualPositions = await getAllTokenAccounts();
    const tokenPositions = actualPositions.filter(acc => 
      acc.mint !== 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' && // USDC
      acc.mint !== 'So11111111111111111111111111111111111111112' && // SOL
      acc.balance > 0
    );
    
    console.log(monitor.header('🚀 SOLANA SCALPER BOT - REAL-TIME DASHBOARD', 80));
    
    // Account Overview
    console.log(monitor.section('💰 ACCOUNT OVERVIEW', 80));
    console.log(monitor.portfolio.balance('Total Value:', stats.accountValue, 'USD'));
    console.log(`${monitor.dim('Return:'.padEnd(15))}${colors.reset} ${monitor.percentage(stats.performance.totalReturn)}`);
    console.log(monitor.portfolio.balance('SOL Balance:', balances.sol, 'SOL'));
    console.log(monitor.portfolio.balance('USDC Balance:', balances.usdc, 'USD'));
    console.log(`${monitor.dim('Trading Phase:'.padEnd(15))}${colors.reset} ${monitor.highlight(stats.phase.toUpperCase())}`);
    
    // Performance Metrics
    console.log(monitor.section('📊 PERFORMANCE METRICS', 80));
    console.log(monitor.trading.performance('Daily P&L:', stats.dailyPnL, true));
    console.log(monitor.trading.performance('Weekly P&L:', stats.weeklyPnL, true));
    console.log(monitor.trading.performance('Win Rate:', stats.performance.winRate, true));
    console.log(monitor.trading.performance('Sharpe Ratio:', stats.performance.sharpeRatio));
    
    // Risk Management
    console.log(monitor.section('🛡️ RISK MANAGEMENT', 80));
    console.log(monitor.system.status('Can Trade', stats.riskMetrics.canTrade ? 'ONLINE' : 'OFFLINE'));
    console.log(monitor.portfolio.balance('Open Positions:', stats.openPositions, 'count'));
    console.log(monitor.portfolio.balance('Max Position Size:', stats.riskMetrics.maxPositionSize, 'USD'));
    console.log(monitor.trading.performance('Stop Loss Level:', stats.riskMetrics.stopLossLevel * 100, true));
    console.log(monitor.trading.performance('Current Exposure:', stats.riskMetrics.currentExposure, true));
    
    // ENHANCED: Show ALL actual positions being monitored
    console.log(monitor.section('📊 ACTIVE POSITIONS (Exit Monitoring)', 80));
    if (tokenPositions.length === 0) {
      console.log(monitor.info('No open positions - Ready for new trades'));
    } else {
      console.log(monitor.info(`Total Positions: ${tokenPositions.length} (ALL being monitored for exits)`));
      tokenPositions.forEach(pos => {
        console.log(monitor.trading.position(pos.mint, pos.balance, 0)); // Value not available here
      });
      console.log(monitor.dim('💡 All positions checked EVERY cycle for profit opportunities'));
    }
    
    // Progress to Goal
    console.log(monitor.section('🎯 PROGRESS TO $2000 TARGET', 80));
    const progressPercent = ((stats.accountValue - this.startValue) / (2000 - this.startValue)) * 100;
    const progressBar = monitor.progressBar(stats.accountValue, 2000, 30);
    console.log(`${monitor.dim('Progress:'.padEnd(15))}${colors.reset} ${progressBar} ${monitor.percentage(Math.min(progressPercent, 100))} to $2000`);
    
    const timeElapsed = (Date.now() - this.startTime) / (1000 * 60 * 60 * 24); // Days
    const timeToTarget = this.estimateTimeToTarget(stats.accountValue, stats.performance.totalReturn);
    console.log(monitor.trading.performance('Time Elapsed:', timeElapsed));
    console.log(`${monitor.dim('Est. Time to Target:'.padEnd(15))}${colors.reset} ${monitor.highlight(timeToTarget)}`);
    
    // Phase-specific guidance
    console.log(monitor.section('💡 CURRENT PHASE GUIDANCE', 80));
    this.displayPhaseGuidance(stats.phase, stats.accountValue);
    
    console.log(monitor.footer(80));
    console.log(`${monitor.dim('Last Updated:')} ${monitor.system.timestamp()}`);
    console.log(monitor.footer(80));
  }

  private calculatePerformance(currentValue: number): { totalReturn: number; winRate: number; sharpeRatio: number } {
    // Handle case where startValue is not initialized
    if (!this.initialized || this.startValue <= 0) {
      console.log(monitor.dim('📊 DEBUG: Monitor not initialized or invalid start value'));
      return { totalReturn: 0, winRate: 0, sharpeRatio: 0 };
    }

    const totalReturn = this.startValue > 0 ? ((currentValue - this.startValue) / this.startValue) * 100 : 0;

    // Use actual trade history from executor
    const tradeHistory = getTradeHistory();

    // Debug logging to understand trade history
    if (tradeHistory.length === 0) {
      console.log(monitor.dim('📊 DEBUG: No trade history found - this may explain 0% win rate'));
    } else {
      console.log(monitor.dim(`📊 DEBUG: Found ${tradeHistory.length} trades in history`));
      const winningTrades = tradeHistory.filter(t => t.profitable).length;
      console.log(monitor.dim(`📊 DEBUG: ${winningTrades} winning trades out of ${tradeHistory.length}`));
    }

    const winningTrades = tradeHistory.filter(t => t.profitable).length;
    const winRate = tradeHistory.length > 0 ? (winningTrades / tradeHistory.length) * 100 : 0;

    // Calculate Sharpe ratio using actual trade returns
    const returns = tradeHistory.map(t => t.pnlPercent);
    const avgReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
    const stdDev = this.calculateStandardDeviation(returns);
    const sharpeRatio = stdDev > 0 ? avgReturn / stdDev : 0;

    return { totalReturn, winRate, sharpeRatio };
  }

  private calculateWeeklyReturn(currentValue: number): number {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoKey = weekAgo.toDateString();
    
    const weekAgoValue = this.dailyStats.get(weekAgoKey) || currentValue;
    return ((currentValue - weekAgoValue) / weekAgoValue) * 100;
  }

  private calculateStandardDeviation(values: number[]): number {
    if (values.length === 0) return 0;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const squareDiffs = values.map(value => Math.pow(value - avg, 2));
    const avgSquareDiff = squareDiffs.reduce((a, b) => a + b, 0) / squareDiffs.length;
    return Math.sqrt(avgSquareDiff);
  }

  private createProgressBar(percent: number, width: number = 20): string {
    const filled = Math.round((percent / 100) * width);
    const empty = width - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
  }

  private estimateTimeToTarget(currentValue: number, totalReturn: number): string {
    if (totalReturn <= 0) return 'Unable to estimate';
    
    const timeElapsed = (Date.now() - this.startTime) / (1000 * 60 * 60 * 24); // Days
    const dailyReturn = totalReturn / timeElapsed;
    
    if (dailyReturn <= 0) return 'Unable to estimate';
    
    const remainingReturn = ((2000 - currentValue) / currentValue) * 100;
    const daysToTarget = remainingReturn / dailyReturn;
    
    if (daysToTarget > 365) return 'More than 1 year';
    if (daysToTarget > 30) return `${Math.round(daysToTarget / 30)} months`;
    return `${Math.round(daysToTarget)} days`;
  }

  private displayPhaseGuidance(phase: TradingPhase, accountValue: number): void {
    switch (phase) {
      case 'survival':
        console.log(monitor.security.warning('🔒 SURVIVAL MODE: Focus on capital preservation', 'HIGH'));
        console.log(monitor.dim('   • Use only high-confidence signals (70%+)'));
        console.log(monitor.dim('   • Single position limit to prevent catastrophic loss'));
        console.log(monitor.dim('   • Target: Reach $50 safely'));
        break;
      case 'growth':
        console.log(monitor.info('📈 GROWTH MODE: Moderate risk, steady gains'));
        console.log(monitor.dim('   • 2-3 positions maximum'));
        console.log(monitor.dim('   • Focus on consistent 15-25% weekly returns'));
        console.log(monitor.dim('   • Target: Reach $200 with confidence'));
        break;
      case 'momentum':
        console.log(monitor.highlight('🚀 MOMENTUM MODE: Scaling up aggressively'));
        console.log(monitor.dim('   • 4-6 positions for diversification'));
        console.log(monitor.dim('   • Higher position sizes with ML optimization'));
        console.log(monitor.dim('   • Target: Reach $1000 through momentum'));
        break;
      case 'scaling':
        console.log(monitor.success('💎 SCALING MODE: Professional-grade trading'));
        console.log(monitor.dim('   • Full portfolio diversification'));
        console.log(monitor.dim('   • Risk parity across strategies'));
        console.log(monitor.dim('   • Target: Final push to $2000+'));
        break;
    }
  }

  recordTrade(pnlPercent: number, profitable: boolean): void {
    // This method is now deprecated - trade recording is handled by the executor
    // We keep this for backward compatibility with risk manager updates
    this.riskManager.updateTradeResult(profitable, pnlPercent);
  }

  updateDailyStats(accountValue: number): void {
    const today = new Date().toDateString();
    this.dailyStats.set(today, accountValue);
    
    // Keep only last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    for (const [date] of this.dailyStats) {
      if (new Date(date) < thirtyDaysAgo) {
        this.dailyStats.delete(date);
      }
    }
  }

  async logAlert(type: 'SUCCESS' | 'WARNING' | 'ERROR', message: string): Promise<void> {
    const timestamp = new Date().toISOString();
    const emoji = type === 'SUCCESS' ? '✅' : type === 'WARNING' ? '⚠️' : '❌';
    
    console.log(`${emoji} [${timestamp}] ${type}: ${message}`);
    
    // In a production environment, you might send this to:
    // - Telegram bot
    // - Discord webhook
    // - Email alert
    // - SMS notification
  }

  async getPerformanceSummary(): Promise<PerformanceMetrics> {
    const balances = await getAllBalances();
    const performance = this.calculatePerformance(balances.totalUSD);
    const tradeHistory = getTradeHistory();

    return {
      currentValue: balances.totalUSD,
      startValue: this.startValue,
      totalReturn: performance.totalReturn,
      dailyReturn: 0, // Will be calculated
      weeklyReturn: this.calculateWeeklyReturn(balances.totalUSD),
      winRate: performance.winRate,
      totalTrades: tradeHistory.length,
      avgTradeReturn: tradeHistory.length > 0 ?
        tradeHistory.reduce((sum, t) => sum + t.pnlPercent, 0) / tradeHistory.length : 0,
      maxDrawdown: 0, // Could be calculated from trade history
      sharpeRatio: performance.sharpeRatio,
      phase: 'survival', // Will be updated
      timeToTarget: this.estimateTimeToTarget(balances.totalUSD, performance.totalReturn)
    };
  }
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
}

export class TelegramNotifier {
  private config: TelegramConfig;
  private notificationLocks = new Set<string>(); // Internal lock management
  private cycleCoordinator = new Map<string, number>(); // Cycle coordination: token -> last notification cycle

  constructor(botToken?: string, chatId?: string) {
    this.config = {
      botToken: botToken || '',
      chatId: chatId || '',
      enabled: !!(botToken && chatId)
    };

    if (!this.config.enabled) {
      console.log('📱 Telegram notifications disabled (missing token or chat ID)');
    } else {
      console.log('📱 Telegram notifications enabled');
    }
  }

  // Get current balances for every notification
  private async getBalanceString(): Promise<string> {
    try {
      const balances = await getAccurateBalances();
      return `💰 ${balances.usdc.toFixed(2)} USDC | ⚡ ${balances.sol.toFixed(4)} SOL`;
    } catch (error) {
      return '💰 Balance unavailable';
    }
  }

  // Blockchain confirmation awareness: Wait for transaction confirmation or fallback to time delay
  private async waitForBlockchainConfirmation(txSignature?: string, fallbackDelayMs: number = 9000): Promise<void> {
    if (!txSignature) {
      // Fallback to time-based delay when no signature available
      console.log(`⏳ No transaction signature provided, using ${fallbackDelayMs/1000}s time delay...`);
      await new Promise(resolve => setTimeout(resolve, fallbackDelayMs));
      return;
    }

    try {
      // TODO: In a full implementation, we could check transaction confirmation status
      // For now, use a shorter delay since we have the signature for idempotency
      console.log(`⏳ Transaction signature available (${txSignature.substring(0, 16)}...), using minimal 1s delay...`);
      await new Promise(resolve => setTimeout(resolve, 1000)); // Minimal delay for Jito transactions
    } catch (error) {
      console.log(`⚠️ Confirmation check failed, falling back to ${fallbackDelayMs/1000}s delay...`);
      await new Promise(resolve => setTimeout(resolve, fallbackDelayMs));
    }
  }

  // Send notification to Telegram
  private async sendMessage(message: string): Promise<void> {
    if (!this.config.enabled) return;

    try {
      const balanceInfo = await this.getBalanceString();
      const fullMessage = `${message}\n\n${balanceInfo}`;

      const response = await fetch(`https://api.telegram.org/bot${this.config.botToken}/sendMessage`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: this.config.chatId,
          text: fullMessage,
          parse_mode: 'HTML'
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Telegram notification failed:', response.status, errorText);
      }
    } catch (error) {
      console.error('❌ Telegram notification error:', error instanceof Error ? error.message : String(error));
    }
  }

  // Buy notification
  async notifyBuy(token: string, amount: number, price: number, usdcSpent: number, txSignature?: string, cycleNumber?: number): Promise<void> {
    // Enhanced idempotency: Use transaction signature if available, fallback to token symbol
    const lockKey = txSignature ? `buy_tx_${txSignature.substring(0, 16)}` : `buy_${token}`;
    
    // Cycle coordination: Prevent notifications for same token within same cycle
    if (cycleNumber !== undefined) {
      const lastCycle = this.cycleCoordinator.get(`buy_${token}`);
      if (lastCycle === cycleNumber) {
        console.log(`⚠️ TELEGRAM: Buy notification already sent for ${token} in cycle ${cycleNumber}`);
        return;
      }
      this.cycleCoordinator.set(`buy_${token}`, cycleNumber);
    }
    
    // CRITICAL FIX: Check internal lock to prevent duplicates
    if (this.notificationLocks.has(lockKey)) {
      const lockType = txSignature ? 'transaction signature' : 'token symbol';
      console.log(`⚠️ TELEGRAM: Buy notification already in progress for ${lockType}: ${lockKey}`);
      return;
    }
    
    // CRITICAL FIX: Check if we've already sent this exact notification recently
    const recentKey = `recent_${lockKey}`;
    if (this.notificationLocks.has(recentKey)) {
      console.log(`⚠️ TELEGRAM: Buy notification already sent recently for ${lockKey}`);
      return;
    }
    
    // Set both locks atomically to prevent race conditions
    this.notificationLocks.add(lockKey);
    this.notificationLocks.add(recentKey);
    
    // Remove recent key after 10 seconds to allow legitimate retries
    setTimeout(() => {
      this.notificationLocks.delete(recentKey);
    }, 10000);
    try {
      // Blockchain confirmation awareness: Wait for confirmation before notifying
      console.log(`⏳ TELEGRAM: Waiting for blockchain confirmation...`);
      await this.waitForBlockchainConfirmation(txSignature, 3000);
      
      console.log(`📱 TELEGRAM: Fetching accurate balance for BUY notification...`);
      const balances = await getAccurateBalances();
      
      const message = `🟢 <b>BUY EXECUTED</b>
🪙 Token: <code>${token}</code>
💵 Spent: $${usdcSpent.toFixed(2)} USDC
📦 Received: ${amount.toFixed(6)} tokens
💲 Price: $${price.toFixed(6)} per token
💰 Wallet: $${balances.usdc.toFixed(6)} USDC | ${balances.sol.toFixed(6)} SOL`;

      await this.sendMessage(message);
    } finally {
      // CRITICAL FIX: Remove lock only after notification fully completes
      this.notificationLocks.delete(lockKey);
    }
  }

  // Sell notification
  async notifySell(token: string, amount: number, price: number, usdcReceived: number, pnl?: number, reason?: string, txSignature?: string, cycleNumber?: number): Promise<void> {
    // Enhanced idempotency: Use transaction signature if available, fallback to token symbol
    const lockKey = txSignature ? `sell_tx_${txSignature.substring(0, 16)}` : `sell_${token}`;
    
    // Cycle coordination: Prevent notifications for same token within same cycle
    if (cycleNumber !== undefined) {
      const lastCycle = this.cycleCoordinator.get(`sell_${token}`);
      if (lastCycle === cycleNumber) {
        console.log(`⚠️ TELEGRAM: Sell notification already sent for ${token} in cycle ${cycleNumber}`);
        return;
      }
      this.cycleCoordinator.set(`sell_${token}`, cycleNumber);
    }
    
    // CRITICAL FIX: Check internal lock to prevent duplicates
    if (this.notificationLocks.has(lockKey)) {
      const lockType = txSignature ? 'transaction signature' : 'token symbol';
      console.log(`⚠️ TELEGRAM: Sell notification already in progress for ${lockType}: ${lockKey}`);
      return;
    }
    
    // CRITICAL FIX: Check if we've already sent this exact notification recently
    const recentKey = `recent_${lockKey}`;
    if (this.notificationLocks.has(recentKey)) {
      console.log(`⚠️ TELEGRAM: Sell notification already sent recently for ${lockKey}`);
      return;
    }
    
    this.notificationLocks.add(lockKey);
    this.notificationLocks.add(recentKey);
    
    // Remove recent key after 10 seconds to allow legitimate retries
    setTimeout(() => {
      this.notificationLocks.delete(recentKey);
    }, 10000);
    try {
      // Blockchain confirmation awareness: Wait for confirmation before notifying
      console.log(`⏳ TELEGRAM: Waiting for blockchain confirmation...`);
      await this.waitForBlockchainConfirmation(txSignature, 3000);
      
      console.log(`📱 TELEGRAM: Fetching accurate balance for SELL notification...`);
      const balances = await getAccurateBalances();
      
      const pnlText = pnl !== undefined ? 
        `📈 P&L: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(4)} (${pnl >= 0 ? '+' : ''}${(pnl/usdcReceived*100).toFixed(2)}%)` : '';
      
      const reasonText = reason ? `🎯 Reason: ${reason}` : '';

      const message = `🔴 <b>SELL EXECUTED</b>
🪙 Token: <code>${token}</code>
📦 Sold: ${amount.toFixed(6)} tokens
💵 Received: $${usdcReceived.toFixed(4)} USDC
💲 Price: $${price.toFixed(6)} per token
💰 Wallet: $${balances.usdc.toFixed(6)} USDC | ${balances.sol.toFixed(6)} SOL
${pnlText}
${reasonText}`.trim();

      await this.sendMessage(message);
    } finally {
      // CRITICAL FIX: Remove lock only after notification fully completes
      this.notificationLocks.delete(lockKey);
    }
  }

  // Position update notification
  async notifyPositionUpdate(token: string, currentValue: number, pnl: number, pnlPct: number): Promise<void> {
    // Simple 9-second delay for blockchain confirmation
    await new Promise(resolve => setTimeout(resolve, 9000));
    
    console.log(`📱 TELEGRAM: Fetching accurate balance for POSITION UPDATE notification...`);
    const balances = await getAccurateBalances();
    
    const message = `📊 <b>POSITION UPDATE</b>
🪙 Token: <code>${token}</code>
💵 Current Value: $${currentValue.toFixed(4)}
📈 P&L: ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(4)} (${pnl >= 0 ? '+' : ''}${(pnlPct*100).toFixed(2)}%)
💰 Wallet: $${balances.usdc.toFixed(6)} USDC | ${balances.sol.toFixed(6)} SOL`;

    await this.sendMessage(message);
  }

  // Error notification
  async notifyError(action: string, token: string, error: string): Promise<void> {
    const message = `❌ <b>ERROR</b>
🎯 Action: ${action}
🪙 Token: <code>${token}</code>
⚠️ Error: ${error}`;

    await this.sendMessage(message);
  }

  // Bot status notification
  async notifyStatus(message: string): Promise<void> {
    const statusMessage = `🤖 <b>BOT STATUS</b>
${message}`;

    await this.sendMessage(statusMessage);
  }

  // Daily summary notification
  async notifyDailySummary(trades: number, totalPnl: number, winRate: number): Promise<void> {
    // Simple 9-second delay for blockchain confirmation
    await new Promise(resolve => setTimeout(resolve, 9000));
    
    console.log(`📱 TELEGRAM: Fetching accurate balance for DAILY SUMMARY notification...`);
    const balances = await getAccurateBalances();
    
    const message = `📈 <b>DAILY SUMMARY</b>
🔄 Total Trades: ${trades}
💰 Total P&L: ${totalPnl >= 0 ? '+' : ''}$${totalPnl.toFixed(2)}
🎯 Win Rate: ${(winRate*100).toFixed(1)}%
💰 Wallet: $${balances.usdc.toFixed(6)} USDC | ${balances.sol.toFixed(6)} SOL`;

    await this.sendMessage(message);
  }
}

// Global instance
let telegramNotifier: TelegramNotifier | null = null;

// Initialize Telegram notifications
export function initializeTelegram(botToken?: string, chatId?: string): TelegramNotifier {
  telegramNotifier = new TelegramNotifier(botToken, chatId);
  return telegramNotifier;
}

// Get the global notifier instance
export function getTelegramNotifier(): TelegramNotifier | null {
  return telegramNotifier;
}


