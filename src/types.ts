export type TokenMint = string;

export interface MarketSnapshot {
  mint: TokenMint;
  symbol?: string;            // token symbol/ticker (e.g., "BONK", "PEPE")
  timestamp: number;          // ms
  priceUsd: number | null;    // null if unknown
  vol1m: number;              // volume (USD) last 1m
  vol5m: number;              // volume (USD) last 5m
  trades5m: number;           // trade count last 5m (more realistic than 1m)
  liquidityUsd: number;       // pooled liquidity (USD)
}

export interface Signal {
  mint: TokenMint;
  reason: string;             // why we enter
  expectedVolatility: string; // e.g., "normal", "spike", "high", "explosive"
  mlSignals?: any;            // Optional ML signals for enhanced position sizing
}

export interface OpenPosition {
  mint: TokenMint;
  buySig: string;             // Jupiter signature buy
  buyPrice: number;           // USD
  qty: number;                // token amount
  openedAt: number;           // epoch ms
}

