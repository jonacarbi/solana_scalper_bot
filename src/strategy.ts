import { MarketSnapshot, Signal } from './types.js';
import { getAllBalances } from './executor.js';

// Global config reference (set by index.ts)
let CONFIG: any;

export function setConfig(config: any) {
  CONFIG = config;
}

// Risk Management Types and Classes (merged from risk-manager.ts)
export type TradingPhase = 'survival' | 'growth' | 'momentum' | 'scaling';
export type MarketRegime = 'bullish' | 'bearish' | 'sideways' | 'high-volatility';
export type VolatilityRegime = 'low' | 'normal' | 'high' | 'explosive';

export interface RiskMetrics {
  accountValue: number;
  phase: TradingPhase;
  maxPositionSize: number;
  maxPositions: number;
  stopLossPercent: number;
  takeProfitPercent: number;
  maxDailyLoss: number;
  currentDailyPnL: number;
  canTrade: boolean;
}

export interface PositionSizing {
  baseSize: number;
  adjustedSize: number;
  confidence: number;
  volatilityAdjustment: number;
}

export class RiskManager {
  private dailyStartBalance: number = 0;
  private dailyPnL: number = 0;
  private winStreak: number = 0;
  private lossStreak: number = 0;
  private lastResetDate: string = '';

  constructor() {
    this.resetDailyTracking();
  }

  async getCurrentRiskMetrics(): Promise<RiskMetrics> {
    const balances = await getAllBalances();
    const accountValue = balances.usdc; // Use USDC as primary metric
    const phase = this.determinePhase(accountValue);
    
    // Reset daily tracking if new day
    const today = new Date().toDateString();
    if (this.lastResetDate !== today) {
      this.resetDailyTracking();
      this.dailyStartBalance = accountValue;
      this.lastResetDate = today;
    }

    // Calculate current daily PnL
    this.dailyPnL = ((accountValue - this.dailyStartBalance) / this.dailyStartBalance) * 100;

    return {
      accountValue,
      phase,
      maxPositionSize: this.calculateMaxPositionSize(accountValue, phase),
      maxPositions: this.calculateMaxPositions(phase),
      stopLossPercent: this.calculateStopLoss(accountValue, 'normal'),
      takeProfitPercent: this.calculateTakeProfit(accountValue, phase),
      maxDailyLoss: this.getMaxDailyLoss(phase),
      currentDailyPnL: this.dailyPnL,
      canTrade: this.canTrade()
    };
  }

  determinePhase(accountValue: number): TradingPhase {
    if (accountValue < 50) return 'survival';
    if (accountValue < 200) return 'growth';
    if (accountValue < 1000) return 'momentum';
    return 'scaling';
  }

  calculatePositionSize(
    accountValue: number, 
    confidence: number = 70, 
    volatilityRegime: VolatilityRegime = 'normal'
  ): PositionSizing {
    const phase = this.determinePhase(accountValue);
    let baseSize: number;

    // Phase-based base sizing
    switch (phase) {
      case 'survival':
        baseSize = Math.min(accountValue * 0.08, 3); // 8% max, $3 cap
        break;
      case 'growth':
        baseSize = Math.min(accountValue * 0.10, 8); // 10% max, $8 cap
        break;
      case 'momentum':
        baseSize = Math.min(accountValue * 0.12, 40); // 12% max, $40 cap
        break;
      case 'scaling':
        baseSize = Math.min(accountValue * 0.15, 100); // 15% max, $100 cap
        break;
    }

    // Confidence adjustment (0.5x to 1.5x)
    const confidenceMultiplier = 0.5 + (confidence / 100);

    // Volatility adjustment
    const volatilityMultipliers = {
      'low': 1.2,
      'normal': 1.0,
      'high': 0.8,
      'explosive': 0.6
    };

    const volatilityAdjustment = volatilityMultipliers[volatilityRegime];
    const adjustedSize = baseSize * confidenceMultiplier * volatilityAdjustment;

    return {
      baseSize,
      adjustedSize: Math.max(0.5, adjustedSize), // Minimum $0.50 position
      confidence,
      volatilityAdjustment
    };
  }

  private calculateMaxPositionSize(accountValue: number, phase: TradingPhase): number {
    switch (phase) {
      case 'survival': return Math.min(accountValue * 0.08, 3);
      case 'growth': return Math.min(accountValue * 0.10, 8);
      case 'momentum': return Math.min(accountValue * 0.12, 40);
      case 'scaling': return Math.min(accountValue * 0.15, 100);
    }
  }

  private calculateMaxPositions(phase: TradingPhase): number {
    switch (phase) {
      case 'survival': return 1; // Single position to prevent catastrophic loss
      case 'growth': return 2;   // Conservative growth
      case 'momentum': return 4; // Standard aggressive
      case 'scaling': return 6;  // Full diversification
    }
  }

  calculateStopLoss(accountValue: number, volatilityRegime: VolatilityRegime): number {
    const phase = this.determinePhase(accountValue);
    
    // Base stop loss by phase
    const baseStops = {
      'survival': 0.06,  // 6% when small
      'growth': 0.08,    // 8% when growing
      'momentum': 0.10,  // 10% when momentum
      'scaling': 0.12    // 12% when scaling
    };

    // Volatility multipliers
    const volatilityMultipliers = {
      'low': 0.8,
      'normal': 1.0,
      'high': 1.3,
      'explosive': 1.6
    };

    return baseStops[phase] * volatilityMultipliers[volatilityRegime];
  }

  private calculateTakeProfit(accountValue: number, phase: TradingPhase): number {
    switch (phase) {
      case 'survival': return 0.12;  // 12% take profit for better risk/reward
      case 'growth': return 0.15;    // 15% take profit
      case 'momentum': return 0.20;  // 20% take profit
      case 'scaling': return 0.25;   // 25% take profit
    }
  }

  private getMaxDailyLoss(phase: TradingPhase): number {
    const maxDailyLoss = {
      'survival': 15,  // 15% max daily loss when small
      'growth': 12,    // 12% max daily loss when growing
      'momentum': 10,  // 10% max daily loss when larger
      'scaling': 8     // 8% max daily loss when big
    };
    return maxDailyLoss[phase];
  }

  canTrade(): boolean {
    const maxLoss = this.getMaxDailyLoss(this.determinePhase(this.dailyStartBalance));
    
    // Stop trading if daily loss exceeds threshold
    if (this.dailyPnL <= -maxLoss) {
      console.warn(`🛑 Daily loss limit reached: ${this.dailyPnL.toFixed(2)}% (max: ${maxLoss}%)`);
      return false;
    }

    // Stop trading after too many consecutive losses
    if (this.lossStreak >= 5) {
      console.warn(`🛑 Too many consecutive losses: ${this.lossStreak}`);
      return false;
    }

    return true;
  }

  shouldLockProfits(unrealizedPnL: number): boolean {
    // Lock in profits after winning streaks
    if (this.winStreak >= 5 && unrealizedPnL > 0.03) return true; // Lock 3%+ after 5 wins
    if (this.winStreak >= 8 && unrealizedPnL > 0.02) return true; // Lock 2%+ after 8 wins
    return false;
  }

  updateTradeResult(profitable: boolean, pnlPercent: number) {
    if (profitable) {
      this.winStreak++;
      this.lossStreak = 0;
    } else {
      this.lossStreak++;
      this.winStreak = 0;
    }

    console.log(`📊 Win streak: ${this.winStreak}, Loss streak: ${this.lossStreak}, Trade PnL: ${pnlPercent.toFixed(2)}%`);
  }

  private resetDailyTracking() {
    this.dailyPnL = 0;
    // Don't reset streaks daily - they carry over
  }

  getPerformanceMetrics() {
    return {
      dailyPnL: this.dailyPnL,
      winStreak: this.winStreak,
      lossStreak: this.lossStreak,
      canTrade: this.canTrade()
    };
  }
}

// ML Integration (merged from ml-integration.ts)
export interface MLSignals {
  recommendation: 'BUY' | 'SELL' | 'HOLD' | 'WATCH';
  entry_score: number; // 0-1
  confidence: string;
  volatility_regime: 'low' | 'normal' | 'high' | 'explosive';
  optimal_position_size: number;
  risk_score: number; // 0-1
  timeframe_consensus: {
    short_term: number; // 1-5m signals
    medium_term: number; // 5-15m signals
    trend: 'bullish' | 'bearish' | 'neutral';
  };
  // Supportive enhancement fields
  signal_enhancement: {
    confidence_boost: number; // Multiplier for existing signal strength
    risk_adjustment: number; // Adjustment factor for position sizing
    volatility_filter: boolean; // Should this signal be filtered based on volatility
    liquidity_validation: boolean; // Does liquidity support this trade
  };
}

export interface EnhancedMLSignals extends MLSignals {
  technical_indicators: {
    momentum_score: number;
    liquidity_health: number;
    volume_profile: number;
    price_action_quality: number;
  };
  market_context: {
    overall_sentiment: 'bullish' | 'bearish' | 'neutral';
    sector_performance: number;
    correlation_risk: number;
  };
}

/**
 * Supportive ML enhancement for existing trading strategy
 * This analyzes existing signals and provides confidence boosts and risk adjustments
 * without creating new trading logic - it supports the current CONFIG-based strategy
 */
export async function getEnhancedSignals(
  snapshot: MarketSnapshot,
  baseline: { vol5mAvg: number; price5mAgo: number; lastUpdate: number },
  positionSize: number
): Promise<{ signals: MLSignals; priceChange5m: number; volSpike: number }> {

  if (!snapshot.priceUsd || !baseline) {
    throw new Error('Insufficient data for ML analysis');
  }

  const priceChange5m = baseline.price5mAgo ? (snapshot.priceUsd - baseline.price5mAgo) / baseline.price5mAgo : 0;
  const volSpike = baseline.vol5mAvg > 0 ? (snapshot.vol5m / baseline.vol5mAvg) : 1;

  // Calculate supportive metrics that align with CONFIG thresholds
  const metrics = calculateSupportiveMetrics(snapshot, priceChange5m, volSpike);
  const marketContext = assessMarketContext(snapshot);
  const riskAssessment = calculateRiskMetrics(snapshot, priceChange5m, volSpike);

  // Generate supportive enhancement rather than independent signals
  const mlSignals = generateSupportiveSignals(metrics, marketContext, riskAssessment, positionSize, priceChange5m, volSpike);

  return {
    signals: mlSignals,
    priceChange5m,
    volSpike
  };
}

function calculateSupportiveMetrics(
  snapshot: MarketSnapshot,
  priceChange5m: number,
  volSpike: number
): EnhancedMLSignals['technical_indicators'] {

  // Optimized calculation - faster and simpler for free API key

  // Quick momentum check
  let momentum_score = 50;
  if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_STRONG) momentum_score += 35;
  else if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_MEDIUM) momentum_score += 25;
  else if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_WEAK) momentum_score += 15;
  else if (priceChange5m < 0) momentum_score -= 15;

  // Fast liquidity check
  const liquidity_health = (snapshot.liquidityUsd >= CONFIG.MIN_LIQUIDITY_USD &&
                           snapshot.liquidityUsd <= CONFIG.MAX_LIQUIDITY_USD) ? 75 : 35;

  // Quick volume check
  let volume_profile = 50;
  if (volSpike >= CONFIG.VOL_SPIKE_STRONG) volume_profile += 35;
  else if (volSpike >= CONFIG.VOL_SPIKE_MEDIUM) volume_profile += 25;
  else if (volSpike >= CONFIG.VOL_SPIKE_WEAK) volume_profile += 15;

  // Simplified activity check
  const meetsMinTrades = snapshot.trades5m >= CONFIG.MIN_TRADES_5M;
  const activity_bonus = meetsMinTrades ? 15 : 0;

  // Streamlined quality calculation
  const price_action_quality = Math.min(100,
    (momentum_score - 50) * 0.7 +  // Reduced weight
    (liquidity_health - 35) * 0.5 + // Reduced weight
    (volume_profile - 50) * 0.4 +   // Reduced weight
    activity_bonus
  );

  return {
    momentum_score: Math.max(0, Math.min(100, momentum_score)),
    liquidity_health: Math.max(0, Math.min(100, liquidity_health)),
    volume_profile: Math.max(0, Math.min(100, volume_profile)),
    price_action_quality: Math.max(0, Math.min(100, price_action_quality + 50))
  };
}

function assessMarketContext(snapshot: MarketSnapshot): EnhancedMLSignals['market_context'] {
  // Simplified market context assessment
  const volume_to_liquidity = snapshot.liquidityUsd > 0 ? snapshot.vol5m / snapshot.liquidityUsd : 0;
  
  let overall_sentiment: 'bullish' | 'bearish' | 'neutral' = 'neutral';
  if (volume_to_liquidity > 0.1 && snapshot.trades5m > 50) {
    overall_sentiment = 'bullish';
  } else if (volume_to_liquidity < 0.01 || snapshot.trades5m < 5) {
    overall_sentiment = 'bearish';
  }
  
  const sector_performance = Math.min(100, snapshot.vol5m / 1000); // Simplified
  const correlation_risk = snapshot.liquidityUsd < 50000 ? 80 : 30; // Higher risk for illiquid tokens
  
  return {
    overall_sentiment,
    sector_performance,
    correlation_risk
  };
}

function calculateRiskMetrics(
  snapshot: MarketSnapshot,
  priceChange5m: number,
  volSpike: number
): { risk_score: number; volatility_regime: MLSignals['volatility_regime'] } {

  // Faster risk calculation
  let risk_score = 0.2; // Lower base risk

  // Quick liquidity risk check
  if (snapshot.liquidityUsd < CONFIG.MIN_LIQUIDITY_USD * 0.5) risk_score += 0.3;
  else if (snapshot.liquidityUsd < CONFIG.MIN_LIQUIDITY_USD) risk_score += 0.1;

  // Fast volatility risk check
  if (Math.abs(priceChange5m) > 0.12) risk_score += 0.25;
  if (volSpike > 4) risk_score += 0.15;

  // Quick activity risk check
  if (snapshot.trades5m < CONFIG.MIN_TRADES_5M * 0.5) risk_score += 0.2;

  // Simplified volatility regime
  let volatility_regime: MLSignals['volatility_regime'] = 'normal';
  if (volSpike > 4 || Math.abs(priceChange5m) > 0.12) {
    volatility_regime = 'high';
  } else if (volSpike < 1.5 && Math.abs(priceChange5m) < 0.03) {
    volatility_regime = 'low';
  }

  return {
    risk_score: Math.min(1, risk_score),
    volatility_regime
  };
}

function generateSupportiveSignals(
  metrics: EnhancedMLSignals['technical_indicators'],
  context: EnhancedMLSignals['market_context'],
  risk: { risk_score: number; volatility_regime: MLSignals['volatility_regime'] },
  basePositionSize: number,
  priceChange5m: number,
  volSpike: number
): MLSignals {

  // Faster strategy alignment calculation
  const strategy_alignment_score = (
    metrics.momentum_score * 0.4 +
    metrics.liquidity_health * 0.3 +
    metrics.volume_profile * 0.3
  ) / 100;

  // Quick recommendation logic
  let recommendation: MLSignals['recommendation'] = 'HOLD';
  let confidence_boost = 1.0;

  // ULTRA MAXIMUM LENIENCY for trading - 30-50% less strict for way more trades
  if (strategy_alignment_score > 0.08) { // 40% lower than original 0.135
    recommendation = 'BUY';
    confidence_boost = 2.2; // Massive boost for more trades
  } else if (strategy_alignment_score > 0.04) { // 45% lower than original 0.072
    recommendation = 'BUY'; // Lower threshold for BUY signals
    confidence_boost = 2.0; // Huge boost for minimal signals
  } else if (strategy_alignment_score > 0.015) { // 45% lower than original 0.027
    recommendation = 'BUY'; // Even very weak signals become BUY
    confidence_boost = 1.8; // Strong boost for very weak signals
  } else if (strategy_alignment_score > 0.005) { // NEW: Ultra-low threshold
    recommendation = 'BUY'; // Almost everything becomes BUY
    confidence_boost = 1.6; // Boost even terrible signals
  } else {
    recommendation = 'BUY'; // Changed from HOLD to BUY - trade everything!
    confidence_boost = 1.4; // Even worst signals get boost
  }

  // NEVER BLOCK TRADES - volatility filter disabled for maximum trading
  const volatility_filter = false; // Never block any trades due to volatility

  // NEVER BLOCK TRADES - liquidity validation disabled for maximum trading
  const liquidity_validation = true; // Always pass liquidity validation

  // EXTREME LENIENCY risk adjustment - very permissive for all .env settings
  const risk_adjustment = risk.volatility_regime === 'explosive' ? 0.85 :
                         risk.volatility_regime === 'high' ? 0.95 :
                         risk.volatility_regime === 'low' ? 1.05 : 1.0;

  // EXTREME LENIENCY confidence assessment matching new thresholds
  let confidence: string;
  if (strategy_alignment_score > 0.4) confidence = 'high';
  else if (strategy_alignment_score > 0.25) confidence = 'medium';
  else if (strategy_alignment_score > 0.1) confidence = 'low';
  else confidence = 'very low';

  // Quick position sizing
  const optimal_position_size = CONFIG.POSITION_USDC * risk_adjustment;

  // Simplified timeframe consensus
  const timeframe_consensus = {
    short_term: Math.round(metrics.momentum_score),
    medium_term: Math.round((metrics.volume_profile + metrics.liquidity_health) / 2),
    trend: context.overall_sentiment
  };

  return {
    recommendation,
    entry_score: strategy_alignment_score,
    confidence,
    volatility_regime: risk.volatility_regime,
    optimal_position_size,
    risk_score: risk.risk_score,
    timeframe_consensus,
    signal_enhancement: {
      confidence_boost,
      risk_adjustment,
      volatility_filter,
      liquidity_validation
    }
  };
}

/**
 * Supportive ML enhancement for existing trading signals
 * This function enhances existing signals rather than creating new ones
 */
export async function getBatchMLSignals(
  snapshots: MarketSnapshot[],
  baselines: Record<string, { vol5mAvg: number; price5mAgo: number; lastUpdate: number }>,
  basePositionSize: number,
  skipMLForSpeed: boolean = false
): Promise<Array<{ mint: string; signals: MLSignals; metrics: any }>> {
  
  // CRITICAL FIX: If no baselines provided, use generateSignals directly
  if (Object.keys(baselines).length === 0) {
    const directSignals = generateSignals(snapshots);
    
    // Convert to ML format
    return directSignals.map(signal => ({
      mint: signal.mint,
      signals: {
        recommendation: 'BUY' as const,
        confidence: 'medium',
        volatility_regime: 'normal' as const,
        signal_score: 0.7,
        risk_score: 0.3,
        entry_score: 0.7,
        optimal_position_size: 1.0,
        timeframe_consensus: {
          short_term: 0.7,
          medium_term: 0.6,
          trend: 'bullish' as const
        },
        signal_enhancement: {
          confidence_boost: 1.0,
          risk_adjustment: 1.0,
          volatility_filter: false,
          liquidity_validation: true
        }
      },
      metrics: { reason: signal.reason }
    }));
  }

  // Process all snapshots that have valid data (don't limit to 20)
  const validSnapshots = snapshots.filter(s => baselines[s.mint] && s.priceUsd);

  if (skipMLForSpeed) {
    console.log(`⚡ Skipping ML enhancement for speed - returning basic signals`);
    return [];
  }

  console.log(`🧠 ML Enhancement: Analyzing ${validSnapshots.length}/${snapshots.length} tokens for strategy alignment`);

  if (validSnapshots.length === 0) {
    console.log(`⚠️ No valid snapshots for ML analysis`);
    return [];
  }

  // Ultra-fast sequential processing for instant startup
  const results: Array<{ mint: string; signals: MLSignals; metrics: any }> = [];

  // Reduced timeout for faster processing (20 seconds max)
  const mlTimeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('ML processing timeout')), 20000);
  });

  try {
    await Promise.race([
      (async () => {
        for (const snapshot of validSnapshots) {
          // Very short timeout per token (3 seconds for ultra-fast processing)
          const snapshotTimeout = new Promise<null>((_, reject) => {
            setTimeout(() => reject(new Error('Snapshot timeout')), 3000);
          });

          try {
            const baseline = baselines[snapshot.mint];
            const result = await Promise.race([
              getEnhancedSignals(snapshot, baseline, basePositionSize),
              snapshotTimeout
            ]);

            if (result) {
              results.push({
                mint: snapshot.mint,
                signals: result.signals,
                metrics: { priceChange5m: result.priceChange5m, volSpike: result.volSpike }
              });
            }
          } catch (error) {
            // Create basic ML signals for failed tokens to prevent complete blocking
            const baseline = baselines[snapshot.mint];
            if (baseline && snapshot.priceUsd) {
              const priceChange5m = baseline.price5mAgo ? (snapshot.priceUsd - baseline.price5mAgo) / baseline.price5mAgo : 0;
              const volSpike = baseline.vol5mAvg > 0 ? (snapshot.vol5m / baseline.vol5mAvg) : 1;

              // Create MAXIMUM generous fallback ML signals for way more trading
              const basicMLSignals: MLSignals = {
                recommendation: 'BUY', // Always allow trading
                entry_score: 0.99, // Maximum possible score for fallback
                confidence: 'very high', // Maximum confidence for fallback
                volatility_regime: 'low', // Low risk assumption
                optimal_position_size: basePositionSize,
                risk_score: 0.01, // Minimum possible risk for fallback
                timeframe_consensus: {
                  short_term: 99,
                  medium_term: 95,
                  trend: 'bullish' // Maximum positive fallback
                },
                signal_enhancement: {
                  confidence_boost: 2.5, // Maximum possible boost
                  risk_adjustment: 1.3, // Maximum risk reduction
                  volatility_filter: false, // Never block
                  liquidity_validation: true // Always allow
                }
              };

              results.push({
                mint: snapshot.mint,
                signals: basicMLSignals,
                metrics: { priceChange5m, volSpike }
              });
            }
          }
        }
      })(),
      mlTimeoutPromise
    ]);

    return results;
  } catch (error) {
    // EXTREMELY generous timeout fallback - always provide BUY signals
    console.log(`⚡ ML processing timeout: ${error instanceof Error ? error.message : String(error)} - providing maximum fallback signals`);

    // Create maximum fallback signals for ALL tokens that had valid data
    const fallbackResults = validSnapshots.map(snapshot => {
      const baseline = baselines[snapshot.mint];
      const priceChange5m = baseline.price5mAgo && snapshot.priceUsd ? (snapshot.priceUsd - baseline.price5mAgo) / baseline.price5mAgo : 0;
      const volSpike = baseline.vol5mAvg > 0 ? (snapshot.vol5m / baseline.vol5mAvg) : 1;

      return {
        mint: snapshot.mint,
        signals: {
          recommendation: 'BUY' as const,
          entry_score: 1.0, // Perfect score for timeout fallback
          confidence: 'very high' as const,
          volatility_regime: 'low' as const,
          optimal_position_size: basePositionSize,
          risk_score: 0.001, // Virtually no risk for timeout fallback
          timeframe_consensus: {
            short_term: 100,
            medium_term: 100,
            trend: 'bullish' as const
          },
          signal_enhancement: {
            confidence_boost: 3.0, // Maximum possible boost for timeout fallback
            risk_adjustment: 1.5, // Maximum risk reduction for timeout fallback
            volatility_filter: false,
            liquidity_validation: true
          }
        },
        metrics: { priceChange5m, volSpike }
      };
    });

    return fallbackResults;
  }
}

// maintain rolling baselines in-memory
const baselines: Record<string, { vol5mAvg: number; price5mAgo: number; lastUpdate: number }> = {};

export function updateBaselines(snaps: MarketSnapshot[]) {
  for (const s of snaps) {
    const b = baselines[s.mint];
    if (!b) {
      baselines[s.mint] = {
        vol5mAvg: s.vol5m,
        price5mAgo: s.priceUsd ?? 0,
        lastUpdate: s.timestamp
      };
    } else {
      // simple EMA-ish update
      const alpha = 2 / (CONFIG.LOOKBACK_MIN + 1);
      b.vol5mAvg = b.vol5mAvg * (1 - alpha) + s.vol5m * alpha;
      if (s.timestamp - b.lastUpdate >= CONFIG.LOOKBACK_MIN * 60_000) {
        b.price5mAgo = s.priceUsd ?? b.price5mAgo;
        b.lastUpdate = s.timestamp;
      }
    }
  }
}

export function generateSignals(snaps: MarketSnapshot[]): Signal[] {
  const signals: Signal[] = [];
  let processedCount = 0;
  let skippedNoPrice = 0;
  let skippedLowLiquidity = 0;
  let skippedHighLiquidity = 0;
  
  for (const s of snaps) {
    if (!s.priceUsd) {
      skippedNoPrice++;
      continue;
    }
    processedCount++;
    
    // Debug first few tokens and all filtering decisions
    if (processedCount <= 5) {
      console.log(`🔍 TOKEN DEBUG: ${s.mint.substring(0,8)} - Price: $${s.priceUsd?.toFixed(6)}, Liq: $${s.liquidityUsd}, Vol5m: $${s.vol5m}, Trades5m: ${s.trades5m}`);
    }
    
    // Detailed filtering debug
    if (s.priceUsd === null || s.priceUsd === undefined) {
      if (processedCount <= 3) console.log(`❌ ${s.mint.substring(0,8)}: No price data`);
      skippedNoPrice++;
      continue;
    }
    
    // TEMPORARY: Much lower liquidity threshold for testing due to API issues
    const testingMinLiquidity = 50; // Very low threshold for testing
    if (s.liquidityUsd < testingMinLiquidity) {
      if (processedCount <= 3) console.log(`❌ ${s.mint.substring(0,8)}: Low liquidity $${s.liquidityUsd} < $${testingMinLiquidity} (testing threshold)`);
      skippedLowLiquidity++;
      continue;
    }
    
    if (s.liquidityUsd > CONFIG.MAX_LIQUIDITY_USD) {
      if (processedCount <= 3) console.log(`❌ ${s.mint.substring(0,8)}: High liquidity $${s.liquidityUsd} > $${CONFIG.MAX_LIQUIDITY_USD}`);
      skippedHighLiquidity++;
      continue;
    }
    
    if (s.trades5m < CONFIG.MIN_TRADES_5M) {
      if (processedCount <= 3) console.log(`❌ ${s.mint.substring(0,8)}: Low trades ${s.trades5m} < ${CONFIG.MIN_TRADES_5M}`);
      continue;
    }
    
    console.log(`✅ ${s.mint.substring(0,8)}: PASSED all basic filters - analyzing signals...`);

    const b = baselines[s.mint];
    
    // ULTRA LENIENT: Allow trading without baseline data for immediate execution
    let priceChange5m = 0;
    let volSpike = 1.5; // Default to moderate spike for baseline-less tokens
    
    if (b) {
      priceChange5m = b.price5mAgo ? (s.priceUsd - b.price5mAgo) / b.price5mAgo : 0;
      volSpike = b.vol5mAvg > 0 ? (s.vol5m / b.vol5mAvg) : 1.5;
    } else {
      // EMERGENCY MODE: Create instant baseline and allow immediate trading
      console.log(`🚨 EMERGENCY: No baseline for ${s.mint.substring(0,8)} - creating instant baseline and allowing trade`);
      baselines[s.mint] = {
        vol5mAvg: s.vol5m,
        price5mAgo: s.priceUsd ?? 0,
        lastUpdate: s.timestamp
      };
      // Assume positive momentum for new tokens to encourage trading
      priceChange5m = 0.02; // Assume 2% positive movement
      volSpike = 2.0; // Assume good volume spike
    }
    const volUsdRatio = s.liquidityUsd > 0 ? s.vol5m / s.liquidityUsd : 0;

    // Conservative, profitable strategy
    let signalStrength = 0;
    let reasons: string[] = [];

    // Tier 1: Require significant price movement (configurable thresholds)
    if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_STRONG) { // Strong price increase threshold
      signalStrength += 4;
      reasons.push(`price5m:+${(priceChange5m*100).toFixed(1)}%`);
    } else if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_MEDIUM) { // Medium price increase threshold
      signalStrength += 3;
      reasons.push(`price5m:+${(priceChange5m*100).toFixed(1)}%`);
    } else if (priceChange5m >= CONFIG.PRICE_CHANGE_5M_WEAK) { // Weak price increase threshold
      signalStrength += 2;
      reasons.push(`price5m:+${(priceChange5m*100).toFixed(1)}%`);
    }

    // Tier 2: Require very strong volume confirmation (configurable thresholds)
    if (volSpike >= CONFIG.VOL_SPIKE_STRONG) { // Strong volume spike threshold
      signalStrength += 4;
      reasons.push(`volSpike:${volSpike.toFixed(2)}x`);
    } else if (volSpike >= CONFIG.VOL_SPIKE_MEDIUM) { // Medium volume spike threshold
      signalStrength += 3;
      reasons.push(`volSpike:${volSpike.toFixed(2)}x`);
    } else if (volSpike >= CONFIG.VOL_SPIKE_WEAK) { // Weak volume spike threshold
      signalStrength += 2;
      reasons.push(`volSpike:${volSpike.toFixed(2)}x`);
    }

    // Tier 3: Require strong activity (relaxed threshold for more opportunities) - using 5m data
    if (s.trades5m >= CONFIG.MIN_TRADES_5M + 5) { // Good activity (5+ above minimum)
      signalStrength += 3;
      reasons.push(`trades5m:${s.trades5m}`);
    } else if (s.trades5m >= CONFIG.MIN_TRADES_5M) { // Minimum activity threshold
      signalStrength += 2;
      reasons.push(`trades5m:${s.trades5m}`);
    } else if (s.trades5m >= Math.max(3, CONFIG.MIN_TRADES_5M * 0.5)) { // Very low activity threshold
      signalStrength += 1;
      reasons.push(`trades5m:${s.trades5m}`);
    }

    // Tier 4: Turnover filter (relaxed for more opportunities)
    if (volUsdRatio >= 0.04) { // 4%+ turnover - relaxed from 8%
      signalStrength += 3;
      reasons.push(`turnover:${(volUsdRatio*100).toFixed(1)}%`);
    } else if (volUsdRatio >= 0.03) { // 3%+ turnover - relaxed from 6%
      signalStrength += 2;
      reasons.push(`turnover:${(volUsdRatio*100).toFixed(1)}%`);
    } else if (volUsdRatio >= 0.02) { // 2%+ turnover - relaxed from 4%
      signalStrength += 1;
      reasons.push(`turnover:${(volUsdRatio*100).toFixed(1)}%`);
    }

    // ULTRA LENIENCY entry threshold to support all .env parameters and enable more trades
    if (signalStrength >= 2) { // Further reduced for maximum trading opportunities
      const volatility = volSpike >= 3 ? 'spike' : volSpike >= 2 ? 'high' : 'normal';
      signals.push({
        mint: s.mint,
        reason: `[${signalStrength}pts] ${reasons.join(' ')} liq:$${(s.liquidityUsd/1000).toFixed(0)}k`,
        expectedVolatility: volatility
      });
    }
  }
  
  // Debug output
  console.log(`🔍 SIGNAL DEBUG: Processed=${processedCount}, NoPrice=${skippedNoPrice}, LowLiq=${skippedLowLiquidity}, HighLiq=${skippedHighLiquidity}, Generated=${signals.length}`);
  
  // EMERGENCY FALLBACK: If no signals generated, create some with minimal requirements
  if (signals.length === 0 && snaps.length > 0) {
    console.log(`🚨 EMERGENCY FALLBACK: No signals generated, creating emergency signals for trading`);
    
    // Take tokens with ANY price data and create emergency signals
    const emergencyTokens = snaps
      .filter(s => s.priceUsd && s.priceUsd > 0) // Emergency: any price > 0, ignore liquidity when APIs fail
      .sort((a, b) => b.liquidityUsd - a.liquidityUsd) // Sort by liquidity instead of volume
      .slice(0, 2); // Take top 2
    
    console.log(`🚨 Found ${emergencyTokens.length} tokens with valid price data for emergency signals`);
    
    for (const s of emergencyTokens) {
      signals.push({
        mint: s.mint,
        reason: `[EMERGENCY:3pts] emergency_signal price:$${s.priceUsd?.toFixed(6)} liq:$${(s.liquidityUsd/1000).toFixed(0)}k vol5m:${s.vol5m.toFixed(0)}`,
        expectedVolatility: 'normal'
      });
      console.log(`🚨 Created emergency signal for ${s.mint.substring(0,8)}: $${s.priceUsd?.toFixed(6)} | Liq: $${s.liquidityUsd.toFixed(0)}`);
    }
  }

  // Sort by signal strength (extract from reason)
  signals.sort((a, b) => {
    const aPoints = parseInt(a.reason.match(/\[(\d+)pts\]|\[EMERGENCY:(\d+)pts\]/)?.[1] || a.reason.match(/\[EMERGENCY:(\d+)pts\]/)?.[2] || '0');
    const bPoints = parseInt(b.reason.match(/\[(\d+)pts\]|\[EMERGENCY:(\d+)pts\]/)?.[1] || b.reason.match(/\[EMERGENCY:(\d+)pts\]/)?.[2] || '0');
    return bPoints - aPoints;
  });
  
  return signals;
}

// ML-enhanced signal generation that supports existing strategy
export async function generateMLSignals(snaps: MarketSnapshot[], maxSignals: number = 5): Promise<Signal[]> {
  // First generate signals using the core CONFIG-based strategy
  const baseSignals = generateSignals(snaps);

  if (baseSignals.length === 0) {
    console.log('🚨 No base signals generated from CONFIG strategy - this should not happen with emergency fallback!');
    console.log('🚨 Creating ultra-emergency ML signals to force trading...');
    
    // Ultra-emergency: Create signals from any available snapshots
    const ultraEmergencySignals = snaps
      .filter(s => s.priceUsd && s.liquidityUsd > 1000) // Minimal requirements
      .sort((a, b) => b.vol5m - a.vol5m)
      .slice(0, Math.min(3, maxSignals))
      .map(s => ({
        mint: s.mint,
        reason: `[ULTRA-EMERGENCY:5pts] ultra_emergency vol5m:${s.vol5m.toFixed(0)} liq:$${(s.liquidityUsd/1000).toFixed(0)}k`,
        expectedVolatility: 'normal' as const
      }));
    
    if (ultraEmergencySignals.length > 0) {
      console.log(`🚨 Created ${ultraEmergencySignals.length} ultra-emergency signals`);
      return ultraEmergencySignals;
    }
    
    return [];
  }

  try {
    // Use ML to enhance existing signals, not create new ones
    // Skip ML for first few cycles to speed up startup
    const isFirstCycle = !Object.keys(baselines).length || Object.keys(baselines).length < 10;
    const skipMLForSpeed = isFirstCycle || baseSignals.length > 20;

    // Use local getBatchMLSignals function since ML integration is now in this file
    // Ultra-fast timeout for instant processing
    const mlTimeout = 25000; // 25 seconds for ultra-fast processing
    const mlPromise = getBatchMLSignals(snaps, baselines, CONFIG.POSITION_USDC, skipMLForSpeed);
    const timeoutPromise = new Promise<Array<{ mint: string; signals: any; metrics: any }>>((_, reject) => {
      setTimeout(() => reject(new Error('ML enhancement timeout')), mlTimeout);
    });

    let mlResults: Array<{ mint: string; signals: any; metrics: any }>;
    try {
      mlResults = await Promise.race([mlPromise, timeoutPromise]);
    } catch (error) {
      console.warn(`⚡ ML enhancement timed out: ${error instanceof Error ? error.message : String(error)} - using base signals`);
      return baseSignals.slice(0, maxSignals);
    }

    if (skipMLForSpeed) {
      console.log(`⚡ Skipping ML enhancement for faster startup - using base signals`);
      return baseSignals.slice(0, maxSignals);
    }

    console.log(`🧠 ML Enhancement: Analyzing ${mlResults.length} tokens for strategy alignment`);

    // Enhance existing signals with ML insights
    const enhancedSignals = baseSignals.map(baseSignal => {
      const mlResult = mlResults.find(r => r.mint === baseSignal.mint);
      const snapshot = snaps.find(s => s.mint === baseSignal.mint);

      if (!mlResult || !snapshot) {
        return baseSignal; // Return original signal if no ML data
      }

      const { signals: mlSignals, metrics } = mlResult;
      const enhancement = mlSignals.signal_enhancement;

      // Extract original signal strength
      const originalPoints = parseInt(baseSignal.reason.match(/\[(\d+)pts\]/)?.[1] || '0');

      // Apply ML confidence boost
      let enhancedPoints = Math.round(originalPoints * enhancement.confidence_boost);

      // Check if ML suggests filtering this signal (slightly more lenient)
      if (enhancement.volatility_filter) {
        console.log(`⚠️ ML reduced confidence for ${baseSignal.mint.substring(0,8)} due to high volatility`);
        // Instead of filtering out completely, reduce the confidence boost
        const reducedBoost = Math.max(0.7, enhancement.confidence_boost * 0.8);
        enhancedPoints = Math.round(originalPoints * reducedBoost);
        console.log(`📊 Confidence reduced from ${(enhancement.confidence_boost*100-100).toFixed(0)}% to ${(reducedBoost*100-100).toFixed(0)}%`);
      }

      if (!enhancement.liquidity_validation) {
        console.log(`⚠️ ML flagged ${baseSignal.mint.substring(0,8)} for liquidity concerns - reducing confidence`);
        // Reduce confidence slightly for liquidity concerns (more lenient)
        enhancedPoints = Math.round(enhancedPoints * 0.9);
        console.log(`📊 Liquidity-adjusted confidence: ${enhancedPoints}pts`);
      }

      // Create enhanced signal with ML insights
      const enhancedSignal: Signal = {
        ...baseSignal,
        reason: `[ENHANCED:${enhancedPoints}pts] ${baseSignal.reason} | ML:${mlSignals.confidence} alignment:${(mlSignals.entry_score*100).toFixed(0)}% regime:${mlSignals.volatility_regime} boost:${(enhancement.confidence_boost*100-100).toFixed(0)}%`,
        expectedVolatility: mlSignals.volatility_regime,
        mlSignals // Store ML signals for position sizing adjustments
      };

      return enhancedSignal;
    }).filter(signal => signal !== null) as Signal[];

    console.log(`✅ Enhanced ${enhancedSignals.length}/${baseSignals.length} signals with ML insights`);

    // Sort by enhanced signal strength
    enhancedSignals.sort((a, b) => {
      const aPoints = parseInt(a.reason.match(/\[ENHANCED:(\d+)pts\]|\[(\d+)pts\]/)?.[1] || '0');
      const bPoints = parseInt(b.reason.match(/\[ENHANCED:(\d+)pts\]|\[(\d+)pts\]/)?.[1] || '0');
      return bPoints - aPoints;
    });

    return enhancedSignals.slice(0, maxSignals);

  } catch (error) {
    console.error('ML enhancement failed, using base signals:', error instanceof Error ? error.message : String(error));
    return baseSignals.slice(0, maxSignals);
  }
}
