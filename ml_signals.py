#!/usr/bin/env python3
"""
ML-Enhanced Trading Signals for Solana Scalper Bot
Provides intelligent entry/exit timing using simple but effective ML models
"""

import json
import sys
import sqlite3
import numpy as np
from typing import Dict, List, Optional
import warnings
warnings.filterwarnings('ignore')

def load_trade_history() -> List[Dict]:
    """Load historical trades from SQLite database"""
    try:
        conn = sqlite3.connect('trades.db')
        cursor = conn.cursor()
        
        # Get all trades with their outcomes
        cursor.execute("""
            SELECT mint, side, qty, price_usd, usdc_value, ts, note
            FROM trades 
            ORDER BY ts DESC 
            LIMIT 1000
        """)
        
        trades = []
        for row in cursor.fetchall():
            trades.append({
                'mint': row[0],
                'side': row[1],
                'qty': row[2],
                'price_usd': row[3],
                'usdc_value': row[4],
                'timestamp': row[5],
                'note': row[6]
            })
        
        conn.close()
        return trades
    except Exception as e:
        print(f"Error loading trades: {e}", file=sys.stderr)
        return []

def calculate_simple_signals(market_data: Dict) -> Dict:
    """
    Calculate simple but effective ML-inspired signals
    Using statistical approaches that work well for crypto
    """
    
    signals = {
        'entry_score': 0.0,
        'exit_score': 0.0,
        'volatility_regime': 'normal',
        'momentum_strength': 0.0
    }
    
    try:
        # Extract key metrics
        price_change_5m = market_data.get('price_change_5m', 0)
        vol_spike = market_data.get('vol_spike', 1)
        trades_1m = market_data.get('trades_1m', 0)
        liquidity_usd = market_data.get('liquidity_usd', 0)
        turnover_ratio = market_data.get('turnover_ratio', 0)
        
        # Momentum Score (0-10)
        momentum_score = 0
        if price_change_5m > 0.05:  # 5%+ move
            momentum_score += 4
        elif price_change_5m > 0.02:  # 2%+ move
            momentum_score += 2
            
        if vol_spike > 3:  # 3x volume
            momentum_score += 3
        elif vol_spike > 1.5:  # 1.5x volume
            momentum_score += 1
            
        if trades_1m > 50:
            momentum_score += 2
        elif trades_1m > 20:
            momentum_score += 1
            
        if turnover_ratio > 0.15:  # 15%+ turnover
            momentum_score += 1
            
        signals['momentum_strength'] = min(momentum_score / 10.0, 1.0)
        
        # Entry Score using MUCH MORE LENIENT ML-like scoring for memecoins
        entry_score = 0
        
        # Price momentum component (30% weight) - MUCH MORE LENIENT
        if price_change_5m > 0.005:  # Even 0.5% movement gets points!
            entry_score += 30 if price_change_5m > 0.02 else 20
        elif price_change_5m > 0.001:  # Even 0.1% gets some points
            entry_score += 10
            
        # Volume anomaly component (25% weight) - MUCH LOWER THRESHOLDS
        if vol_spike > 1.1:  # Just 10% volume increase!
            entry_score += 25 if vol_spike > 1.5 else 15
        elif vol_spike > 0.8:  # Even reduced volume gets some points
            entry_score += 5
            
        # Activity component (20% weight) - VERY LOW BARS
        if trades_1m > 5:  # Just 5 trades per minute!
            entry_score += 20 if trades_1m > 15 else 15
        elif trades_1m > 1:  # Even 1 trade gets points
            entry_score += 10
            
        # Liquidity component (15% weight) - MUCH WIDER RANGE
        if 3_000 < liquidity_usd < 50_000_000:  # Very wide sweet spot
            entry_score += 15
        elif 1_000 < liquidity_usd < 100_000_000:  # Even wider range
            entry_score += 10
            
        # Turnover component (10% weight) - MUCH LOWER REQUIREMENTS
        if turnover_ratio > 0.01:  # Just 1% turnover!
            entry_score += 10 if turnover_ratio > 0.05 else 8
        elif turnover_ratio > 0.005:  # Even 0.5% gets points
            entry_score += 5
            
        signals['entry_score'] = min(entry_score / 100.0, 1.0)
        
        # Volatility Regime Classification
        if vol_spike > 4 and price_change_5m > 0.08:
            signals['volatility_regime'] = 'explosive'
        elif vol_spike > 2 and price_change_5m > 0.04:
            signals['volatility_regime'] = 'high'
        elif vol_spike > 1.5 or price_change_5m > 0.02:
            signals['volatility_regime'] = 'elevated'
        else:
            signals['volatility_regime'] = 'normal'
            
        # Exit Score (higher = more likely to exit)
        exit_score = 0
        
        # If we're in explosive regime, exit faster
        if signals['volatility_regime'] == 'explosive':
            exit_score += 0.3
        elif signals['volatility_regime'] == 'high':
            exit_score += 0.1
            
        # If momentum is weakening
        if vol_spike < 1.2:  # Volume dying down
            exit_score += 0.2
            
        if trades_1m < 15:  # Activity dropping
            exit_score += 0.1
            
        signals['exit_score'] = min(exit_score, 1.0)
        
    except Exception as e:
        print(f"Error calculating signals: {e}", file=sys.stderr)
    
    return signals

def get_optimal_position_size(entry_score: float, base_size: float) -> float:
    """Calculate optimal position size based on entry confidence"""
    
    # Conservative sizing for $20 budget
    if entry_score > 0.8:  # Very high confidence
        return min(base_size * 1.4, 3.5)
    elif entry_score > 0.6:  # High confidence
        return min(base_size * 1.2, 3.0)
    elif entry_score > 0.4:  # Medium confidence
        return base_size
    else:  # Low confidence
        return base_size * 0.8

def main():
    """Main function called by Node.js"""
    try:
        # Read market data from stdin
        input_data = json.loads(sys.stdin.read())
        
        # Calculate ML signals
        signals = calculate_simple_signals(input_data)
        
        # Add position sizing recommendation
        base_size = input_data.get('base_position_size', 2.5)
        optimal_size = get_optimal_position_size(signals['entry_score'], base_size)
        signals['optimal_position_size'] = optimal_size
        
        # Add trade recommendations - MUCH MORE AGGRESSIVE FOR MEMECOINS
        if signals['entry_score'] > 0.3:  # Lower threshold for BUY
            signals['recommendation'] = 'BUY'
            signals['confidence'] = 'HIGH' if signals['entry_score'] > 0.6 else 'MEDIUM'
        elif signals['entry_score'] > 0.15:  # Much lower threshold for WATCH
            signals['recommendation'] = 'WATCH'
            signals['confidence'] = 'LOW'
        else:
            signals['recommendation'] = 'PASS'
            signals['confidence'] = 'NONE'
            
        # Output results
        print(json.dumps(signals, indent=2))
        
    except Exception as e:
        error_result = {
            'error': str(e),
            'entry_score': 0.0,
            'recommendation': 'ERROR'
        }
        print(json.dumps(error_result), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
