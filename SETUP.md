# Solana Scalper Bot Setup

## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs


## Prerequisites

1. Node.js (v18 or higher)
2. npm or yarn
3. A Solana wallet with some SOL and USDC for trading

## Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with the following variables:

```env
# Solana RPC Configuration
RPC_URL=https://api.mainnet-beta.solana.com

# Wallet Configuration (IMPORTANT: Keep these secure!)
PRIVATE_KEY=your_64_number_keypair_json_array
PUBLIC_KEY=YourPublicKeyHere

# Token Configuration
BASE_MINT=So11111111111111111111111111111111111111112
QUOTE_MINT=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v
TOKENS=["DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw"]

# Trading Parameters
POSITION_USDC=3
MAX_OPEN_POSITIONS=3
SLIPPAGE_BPS=150
TAKE_PROFIT_PCT=0.04
STOP_LOSS_PCT=0.025
TIMEOUT_SEC=600

# Bot Configuration
POLL_INTERVAL_MS=10000
LOOKBACK_MIN=5

# API Keys (Optional)
BIRDEYE_API_KEY=your_birdeye_api_key_here
```

## Configuration Details

### Wallet Configuration
- `PRIVATE_KEY`: Your wallet's private key as a JSON array of 64 numbers
- `PUBLIC_KEY`: Your wallet's public key as a base58 string

### Token Configuration
- `BASE_MINT`: wSOL mint address (default: So11111111111111111111111111111111111111112)
- `QUOTE_MINT`: USDC mint address (default: EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v)
- `TOKENS`: JSON array of token mint addresses to monitor for trading opportunities

### Trading Parameters
- `POSITION_USDC`: Amount of USDC to use per position (default: 3)
- `MAX_OPEN_POSITIONS`: Maximum number of open positions (default: 3)
- `SLIPPAGE_BPS`: Slippage tolerance in basis points (default: 150 = 1.5%)
- `TAKE_PROFIT_PCT`: Take profit percentage (default: 0.04 = 4%)
- `STOP_LOSS_PCT`: Stop loss percentage (default: 0.025 = 2.5%)
- `TIMEOUT_SEC`: Position timeout in seconds (default: 600 = 10 minutes)

### Bot Configuration
- `POLL_INTERVAL_MS`: How often to check for signals in milliseconds (default: 10000 = 10 seconds)
- `LOOKBACK_MIN`: Lookback period for baseline calculations in minutes (default: 5)

### API Keys
- `BIRDEYE_API_KEY`: Optional Birdeye API key for enhanced trade data

## Running the Bot

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm run build
npm start
```

## How It Works

1. **Data Collection**: Fetches live price and volume data from DexScreener and optionally Birdeye APIs
2. **Signal Generation**: Applies trigger logic based on price movements and volume spikes
3. **Trade Execution**: Executes buy/sell orders via Jupiter aggregator
4. **Position Management**: Manages open positions with take profit, stop loss, and timeout rules
5. **Logging**: Records all trades in SQLite database (`trades.db`)

## Strategy Logic

The bot currently implements a simple momentum strategy:
- **Entry Signal**: Price increase of 2%+ in 5-minute window AND 1.5x+ volume spike AND 20+ trades in 1 minute
- **Exit Conditions**: 
  - Take profit at 4% gain
  - Stop loss at 2.5% loss
  - Timeout after 10 minutes

## Safety Notes

⚠️ **IMPORTANT SECURITY WARNINGS**:
- Never commit your `.env` file to version control
- Keep your private keys secure and never share them
- Start with small position sizes for testing
- This bot trades real money - use at your own risk
- Always test on devnet first before using mainnet

## Database

The bot creates a `trades.db` SQLite file to log all trading activity:
- `trades` table: Records all buy/sell transactions
- `positions` table: Tracks currently open positions

## Monitoring

Check the console output for:
- Trading signals and executions
- Position updates
- Error messages
- API rate limiting issues

## Troubleshooting

1. **Private Key Errors**: Ensure your PRIVATE_KEY is a valid JSON array of 64 numbers
2. **RPC Errors**: Check your RPC_URL and internet connection
3. **Trading Errors**: Ensure you have sufficient USDC balance and SOL for transaction fees
4. **API Errors**: Check rate limits on DexScreener and Birdeye APIs

























































































