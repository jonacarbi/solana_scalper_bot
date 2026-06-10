// ✨ VISUAL ENHANCEMENT MODULE - Beautiful Terminal Output for Solana Scalper Bot
// 🎨 Creates stunning console output with colors, boxes, and animations
// 🚀 Lightweight ANSI escape codes - no heavy dependencies

// ANSI Color Codes
const colors = {
  // Basic colors
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  
  // Foreground colors
  black: '\x1b[30m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  
  // Bright foreground colors
  brightRed: '\x1b[91m',
  brightGreen: '\x1b[92m',
  brightYellow: '\x1b[93m',
  brightBlue: '\x1b[94m',
  brightMagenta: '\x1b[95m',
  brightCyan: '\x1b[96m',
  brightWhite: '\x1b[97m',
  
  // Background colors
  bgBlack: '\x1b[40m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgBlue: '\x1b[44m',
  bgMagenta: '\x1b[45m',
  bgCyan: '\x1b[46m',
  bgWhite: '\x1b[47m',
};

// 🎨 Visual Styling Functions
export const visual = {
  // Color helper functions
  success: (text: string) => `${colors.brightGreen}${text}${colors.reset}`,
  error: (text: string) => `${colors.brightRed}${text}${colors.reset}`,
  warning: (text: string) => `${colors.brightYellow}${text}${colors.reset}`,
  info: (text: string) => `${colors.brightCyan}${text}${colors.reset}`,
  highlight: (text: string) => `${colors.brightMagenta}${text}${colors.reset}`,
  dim: (text: string) => `${colors.dim}${text}${colors.reset}`,
  bold: (text: string) => `${colors.bright}${text}${colors.reset}`,
  
  // 📦 Box drawing characters
  box: {
    topLeft: '╭',
    topRight: '╮',
    bottomLeft: '╰',
    bottomRight: '╯',
    horizontal: '─',
    vertical: '│',
    cross: '┼',
    teeDown: '┬',
    teeUp: '┴',
    teeRight: '├',
    teeLeft: '┤',
  },
  
  // 🎯 Create beautiful headers with boxes
  header: (title: string, width: number = 60) => {
    const padding = Math.max(0, width - title.length - 2);
    const leftPad = Math.floor(padding / 2);
    const rightPad = padding - leftPad;
    
    const topLine = visual.box.topLeft + visual.box.horizontal.repeat(width - 2) + visual.box.topRight;
    const titleLine = visual.box.vertical + ' '.repeat(leftPad) + visual.bold(title) + ' '.repeat(rightPad) + visual.box.vertical;
    const bottomLine = visual.box.bottomLeft + visual.box.horizontal.repeat(width - 2) + visual.box.bottomRight;
    
    return visual.info(topLine) + '\n' + visual.info(titleLine) + '\n' + visual.info(bottomLine);
  },
  
  // 🎯 Create section dividers
  divider: (text?: string, width: number = 60) => {
    if (text) {
      const padding = Math.max(0, width - text.length - 4);
      const leftPad = Math.floor(padding / 2);
      const rightPad = padding - leftPad;
      return visual.dim(visual.box.horizontal.repeat(leftPad) + '[ ') + visual.bold(text) + visual.dim(' ]' + visual.box.horizontal.repeat(rightPad));
    }
    return visual.dim(visual.box.horizontal.repeat(width));
  },
  
  // 💰 Format currency values with colors
  currency: (amount: number, symbol: string = '$') => {
    const formatted = amount.toFixed(2);
    if (amount > 0) {
      return visual.success(`${symbol}${formatted}`);
    } else if (amount < 0) {
      return visual.error(`${symbol}${formatted}`);
    }
    return visual.dim(`${symbol}${formatted}`);
  },
  
  // 📊 Format percentages with colors
  percentage: (value: number, decimals: number = 1) => {
    const formatted = value.toFixed(decimals) + '%';
    if (value > 0) {
      return visual.success(`+${formatted}`);
    } else if (value < 0) {
      return visual.error(formatted);
    }
    return visual.dim(formatted);
  },
  
  // ⏰ Format timestamps
  timestamp: () => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { 
      hour12: false, 
      hour: '2-digit', 
      minute: '2-digit', 
      second: '2-digit' 
    });
    return visual.dim(`[${timeStr}]`);
  },
  
  // 🎯 Create progress bars
  progressBar: (current: number, total: number, width: number = 20) => {
    const percentage = Math.min(100, Math.max(0, (current / total) * 100));
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;
    
    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    const percentText = percentage.toFixed(1) + '%';
    
    if (percentage >= 80) {
      return visual.success(bar) + ' ' + visual.success(percentText);
    } else if (percentage >= 50) {
      return visual.warning(bar) + ' ' + visual.warning(percentText);
    } else {
      return visual.error(bar) + ' ' + visual.error(percentText);
    }
  },
  
  // 🏷️ Create status badges
  badge: (text: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    const badge = ` ${text} `;
    switch (type) {
      case 'success': return `${colors.bgGreen}${colors.black}${badge}${colors.reset}`;
      case 'error': return `${colors.bgRed}${colors.white}${badge}${colors.reset}`;
      case 'warning': return `${colors.bgYellow}${colors.black}${badge}${colors.reset}`;
      case 'info': return `${colors.bgBlue}${colors.white}${badge}${colors.reset}`;
      default: return badge;
    }
  },
  
  // 🎨 Create beautiful tables
  table: (headers: string[], rows: string[][], maxWidth: number = 80) => {
    if (rows.length === 0) return '';
    
    // Calculate column widths
    const colWidths = headers.map((header, i) => {
      const maxContent = Math.max(
        header.length,
        ...rows.map(row => (row[i] || '').toString().length)
      );
      return Math.min(maxContent + 2, Math.floor(maxWidth / headers.length));
    });
    
    // Create separator line
    const separator = visual.box.teeRight + 
      colWidths.map(width => visual.box.horizontal.repeat(width)).join(visual.box.cross) + 
      visual.box.teeLeft;
    
    // Create header
    const headerRow = visual.box.vertical + 
      headers.map((header, i) => 
        ' ' + visual.bold(header.padEnd(colWidths[i] - 1))
      ).join(visual.box.vertical) + 
      visual.box.vertical;
    
    // Create data rows
    const dataRows = rows.map(row => 
      visual.box.vertical + 
      row.map((cell, i) => 
        ' ' + (cell || '').toString().padEnd(colWidths[i] - 1)
      ).join(visual.box.vertical) + 
      visual.box.vertical
    );
    
    // Top border
    const topBorder = visual.box.topLeft + 
      colWidths.map(width => visual.box.horizontal.repeat(width)).join(visual.box.teeDown) + 
      visual.box.topRight;
    
    // Bottom border
    const bottomBorder = visual.box.bottomLeft + 
      colWidths.map(width => visual.box.horizontal.repeat(width)).join(visual.box.teeUp) + 
      visual.box.bottomRight;
    
    return [
      visual.info(topBorder),
      visual.info(headerRow),
      visual.info(separator),
      ...dataRows.map(row => visual.info(row)),
      visual.info(bottomBorder)
    ].join('\n');
  }
};

// 🎯 Enhanced logging functions with beautiful formatting
export const log = {
  // 🚀 Startup messages
  startup: (message: string) => {
    console.log(visual.success('🚀 ') + visual.bold(message));
  },
  
  // ✅ Success messages
  success: (message: string) => {
    console.log(visual.success('✅ ') + message);
  },
  
  // ❌ Error messages
  error: (message: string) => {
    console.log(visual.error('❌ ') + message);
  },
  
  // ⚠️ Warning messages
  warning: (message: string) => {
    console.log(visual.warning('⚠️  ') + message);
  },
  
  // ℹ️ Info messages
  info: (message: string) => {
    console.log(visual.info('ℹ️  ') + message);
  },
  
  // 🎯 Trade messages
  trade: (message: string) => {
    console.log(visual.highlight('🎯 ') + message);
  },
  
  // 💰 Balance messages
  balance: (message: string) => {
    console.log(visual.success('💰 ') + message);
  },
  
  // 📊 Data messages
  data: (message: string) => {
    console.log(visual.info('📊 ') + message);
  },
  
  // 🔄 Process messages
  process: (message: string) => {
    console.log(visual.info('🔄 ') + message);
  },
  
  // 🛑 Shutdown messages
  shutdown: (message: string) => {
    console.log(visual.error('🛑 ') + visual.bold(message));
  },
  
  // 📈 Position messages
  position: (message: string) => {
    console.log(visual.highlight('📈 ') + message);
  },
  
  // ⚡ Performance messages
  performance: (message: string) => {
    console.log(visual.warning('⚡ ') + message);
  },
  
  // 🎪 Custom formatted message with timestamp
  custom: (emoji: string, message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    const coloredMessage = type === 'success' ? visual.success(message) :
                          type === 'error' ? visual.error(message) :
                          type === 'warning' ? visual.warning(message) :
                          visual.info(message);
    console.log(`${visual.timestamp()} ${emoji} ${coloredMessage}`);
  },
  
  // 🎨 Beautiful section headers
  section: (title: string) => {
    console.log('\n' + visual.header(title) + '\n');
  },
  
  // 📋 Create beautiful summaries
  summary: (title: string, data: { [key: string]: any }) => {
    console.log('\n' + visual.divider(title));
    Object.entries(data).forEach(([key, value]) => {
      const formattedValue = typeof value === 'number' ? 
        (key.toLowerCase().includes('usd') || key.toLowerCase().includes('price') ? 
          visual.currency(value) : value.toString()) : 
        value.toString();
      console.log(`  ${visual.dim('•')} ${visual.bold(key)}: ${formattedValue}`);
    });
    console.log(visual.divider());
  }
};

// 🎯 Trading-specific visual helpers
export const trading = {
  // 🚀 Buy order display
  buyOrder: (token: string, amount: number, price: number, signature?: string) => {
    const tokenShort = token.substring(0, 8);
    const priceFormatted = visual.currency(price);
    const amountFormatted = visual.currency(amount);
    const sigFormatted = signature ? visual.dim(`→ ${signature.substring(0, 8)}`) : '';
    
    log.custom('🚀', `BUY ${visual.bold(tokenShort)} ${amountFormatted} @ ${priceFormatted} ${sigFormatted}`, 'success');
  },
  
  // 💸 Sell order display
  sellOrder: (token: string, amount: number, price: number, pnl: number, signature?: string) => {
    const tokenShort = token.substring(0, 8);
    const priceFormatted = visual.currency(price);
    const amountFormatted = visual.currency(amount);
    const pnlFormatted = visual.percentage(pnl);
    const sigFormatted = signature ? visual.dim(`→ ${signature.substring(0, 8)}`) : '';
    
    const type = pnl >= 0 ? 'success' : 'error';
    log.custom('💸', `SELL ${visual.bold(tokenShort)} ${amountFormatted} @ ${priceFormatted} ${pnlFormatted} ${sigFormatted}`, type);
  },
  
  // 📊 Portfolio summary
  portfolio: (balances: { sol: number, usdc: number, totalUSD: number }, positions: number) => {
    log.summary('Portfolio Status', {
      'SOL Balance': `${balances.sol.toFixed(4)} SOL`,
      'USDC Balance': visual.currency(balances.usdc),
      'Total Value': visual.currency(balances.totalUSD),
      'Open Positions': `${positions} positions`
    });
  },
  
  // 🎯 Cycle header
  cycleHeader: (cycle: number, mode: string, tokensCount: number) => {
    const timestamp = new Date().toLocaleTimeString('en-US', { hour12: false });
    const header = `Cycle #${cycle} - ${mode} - ${tokensCount} tokens`;
    console.log(`\n${visual.info('⏰')} ${visual.dim(`[${timestamp}]`)} ${visual.bold(header)}`);
  },
  
  // 📈 Position status table
  positionTable: (positions: Array<{mint: string, balance: number, price?: number, pnl?: number}>) => {
    if (positions.length === 0) {
      log.info('No open positions');
      return;
    }
    
    const headers = ['Token', 'Balance', 'Price', 'P&L'];
    const rows = positions.map(pos => [
      pos.mint.substring(0, 8),
      pos.balance.toFixed(6),
      pos.price ? `$${pos.price.toFixed(6)}` : 'N/A',
      pos.pnl !== undefined ? visual.percentage(pos.pnl) : 'N/A'
    ]);
    
    console.log('\n' + visual.table(headers, rows));
  }
};
