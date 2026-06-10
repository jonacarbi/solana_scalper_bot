# ⚡ Solana Scalper/Momentum Bot — TypeScript Starter

A minimal, budget-friendly framework for automated Solana token trading. This bot:
- Pulls price/volume data from DexScreener (and optionally Birdeye)
- Checks momentum triggers (price/volume/trade-count bursts)
- Executes buys/sells via Jupiter
- Logs trades to SQLite (via better-sqlite3)

Works on free tiers; no full mempool/RPC scanning required.

## 📋 Prerequisites

- Node.js 18+ (built-in fetch)
- Solana CLI installed (for key management if you want)

## 🚀 Quick Setup

1. **Clone and install dependencies:**
   ```bash
   npm install
   ```

2. **Create your environment file:**
   ```bash
   cp env.example .env
   ```

3. **Configure your `.env` file:**
   - Add your Solana private key as a JSON array (NEVER commit this!)
   - Add your public key
   - Update token mints you want to trade
   - Adjust risk parameters

4. **Run the bot:**
   ```bash
   npm run dev
   ```

## 📁 Project Structure

```
solana-scalper-bot/
├─ src/
│  ├─ index.ts          # main loop
│  ├─ config.ts         # env + constants
│  ├─ db.ts             # sqlite (better-sqlite3)
│  ├─ data.ts           # market data (DexScreener/Birdeye)
│  ├─ strategy.ts       # momentum triggers + exits
│  ├─ executor.ts       # Jupiter quote/swap + send
│  └─ types.ts          # shared types
├─ env.example          # Environment template
├─ .env                 # Your actual config (create this)
└─ tsconfig.json
```

## ⚙️ Configuration

### Key Environment Variables

- `PRIVATE_KEY`: Your Solana wallet private key as JSON array
- `PUBLIC_KEY`: Your Solana wallet public key
- `TOKENS`: Array of token mints to monitor for momentum
- `POSITION_USDC`: USDC amount per trade (start small!)
- `MAX_OPEN_POSITIONS`: Maximum concurrent positions
- `TAKE_PROFIT_PCT`: Take profit percentage (e.g., 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (e.g., 0.025 = 2.5%)

### Token Mints

Update the `TOKENS` array with real token mints you want to trade:
- BONK: `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw`
- USDT: `Es9vMFrzaCER1q5YpS9mW7UHBQGryuVKy7jH9MuNo9dA`

Replace placeholder mints with actual ones you want to trade.

## 🔧 Scripts

- `npm run dev` - Run in development mode
- `npm run build` - Build TypeScript to JavaScript
- `npm run start` - Run compiled JavaScript

## 🛡️ Safety Notes

1. **Start Small**: Use tiny position sizes (`POSITION_USDC=1-3`)
2. **Test First**: Run on testnet or with minimal amounts
3. **Monitor Closely**: Watch the console logs and SQLite database
4. **Update Decimals**: Add correct decimal counts for your tokens in `config.ts`
5. **Rate Limits**: Switch to a paid RPC if you hit limits

## 📊 Database

The bot creates a `trades.db` SQLite file that tracks:
- All trades (buys/sells) with timestamps and signatures
- Open positions with entry prices and quantities

## 🔧 Easy Extensions

- Telegram alerts on buys/sells
- Wallet PnL ranking and performance tracking
- Dynamic position sizing based on signal strength
- Multiple strategy combinations
- Web dashboard for monitoring

## ⚠️ Disclaimer

This is educational software. Trading cryptocurrencies involves risk. Always:
- Test thoroughly before using real funds
- Start with minimal position sizes
- Never trade more than you can afford to lose
- Understand the code before running it

## 📝 License

MIT License - Use at your own risk.



