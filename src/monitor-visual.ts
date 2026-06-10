// 🎨 MONITORING VISUAL ENHANCEMENT MODULE
// ✨ Beautiful terminal output for Solana Scalper Bot monitoring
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
  
  // Bright background colors
  bgBrightRed: '\x1b[101m',
  bgBrightGreen: '\x1b[102m',
  bgBrightYellow: '\x1b[103m',
  bgBrightBlue: '\x1b[104m',
  bgBrightMagenta: '\x1b[105m',
  bgBrightCyan: '\x1b[106m',
  bgBrightWhite: '\x1b[107m'
};

// Box drawing characters
const box = {
  // Single line
  h: '─', v: '│', tl: '┌', tr: '┐', bl: '└', br: '┘',
  // Double line
  h2: '═', v2: '║', tl2: '╔', tr2: '╗', bl2: '╚', br2: '╝',
  // Mixed
  h1v2: '═', v1h2: '║',
  // Corners
  cross: '┼', t: '┬', b: '┴', l: '├', r: '┤',
  // Arrows
  arrowUp: '▲', arrowDown: '▼', arrowRight: '▶', arrowLeft: '◀'
};

// Visual enhancement functions
export const monitor = {
  // Color functions
  success: (text: string) => `${colors.brightGreen}${text}${colors.reset}`,
  error: (text: string) => `${colors.brightRed}${text}${colors.reset}`,
  warning: (text: string) => `${colors.brightYellow}${text}${colors.reset}`,
  info: (text: string) => `${colors.brightBlue}${text}${colors.reset}`,
  highlight: (text: string) => `${colors.brightCyan}${text}${colors.reset}`,
  dim: (text: string) => `${colors.dim}${text}${colors.reset}`,
  bold: (text: string) => `${colors.bright}${text}${colors.reset}`,
  
  // Status colors
  positive: (text: string) => `${colors.brightGreen}${text}${colors.reset}`,
  negative: (text: string) => `${colors.brightRed}${text}${colors.reset}`,
  neutral: (text: string) => `${colors.brightWhite}${text}${colors.reset}`,
  
  // Currency formatting
  currency: (amount: number, showSign: boolean = true) => {
    const sign = showSign && amount >= 0 ? '+' : '';
    const color = amount >= 0 ? colors.brightGreen : colors.brightRed;
    return `${color}${sign}$${amount.toFixed(2)}${colors.reset}`;
  },
  
  // Percentage formatting
  percentage: (value: number, showSign: boolean = true) => {
    const sign = showSign && value >= 0 ? '+' : '';
    const color = value >= 0 ? colors.brightGreen : colors.brightRed;
    return `${color}${sign}${value.toFixed(2)}%${colors.reset}`;
  },
  
  // Status badges
  badge: {
    active: () => `${colors.bgBrightGreen}${colors.black} ✅ ACTIVE ${colors.reset}`,
    inactive: () => `${colors.bgBrightRed}${colors.black} ❌ INACTIVE ${colors.reset}`,
    warning: () => `${colors.bgBrightYellow}${colors.black} ⚠️ WARNING ${colors.reset}`,
    success: () => `${colors.bgBrightGreen}${colors.black} ✅ SUCCESS ${colors.reset}`,
    error: () => `${colors.bgBrightRed}${colors.black} ❌ ERROR ${colors.reset}`,
    info: () => `${colors.bgBrightBlue}${colors.black} ℹ️ INFO ${colors.reset}`,
    trading: () => `${colors.bgBrightMagenta}${colors.black} 🚀 TRADING ${colors.reset}`,
    monitoring: () => `${colors.bgBrightCyan}${colors.black} 👁️ MONITORING ${colors.reset}`
  },
  
  // Headers and sections
  header: (title: string, width: number = 80) => {
    const padding = Math.max(0, width - title.length - 2);
    const leftPad = Math.floor(padding / 2);
    const rightPad = padding - leftPad;
    return `\n${colors.brightCyan}${box.tl2}${box.h2.repeat(leftPad)} ${title} ${box.h2.repeat(rightPad)}${box.tr2}${colors.reset}`;
  },
  
  section: (title: string, width: number = 80) => {
    const padding = Math.max(0, width - title.length - 2);
    const leftPad = Math.floor(padding / 2);
    const rightPad = padding - leftPad;
    return `\n${colors.brightYellow}${box.tl}${box.h.repeat(leftPad)} ${title} ${box.h.repeat(rightPad)}${box.tr}${colors.reset}`;
  },
  
  footer: (width: number = 80) => {
    return `${colors.brightCyan}${box.bl2}${box.h2.repeat(width)}${box.br2}${colors.reset}\n`;
  },
  
  divider: (width: number = 80, char: string = box.h) => {
    return `${colors.dim}${char.repeat(width)}${colors.reset}`;
  },
  
  // Progress bars
  progressBar: (current: number, total: number, width: number = 20, showPercent: boolean = true) => {
    const percent = Math.min(100, Math.max(0, (current / total) * 100));
    const filled = Math.round((percent / 100) * width);
    const empty = width - filled;
    
    const bar = `${colors.brightGreen}█${colors.reset}`.repeat(filled) + 
                `${colors.dim}░${colors.reset}`.repeat(empty);
    
    const percentText = showPercent ? ` ${percent.toFixed(1)}%` : '';
    return `[${bar}]${percentText}`;
  },
  
  // Tables
  table: {
    header: (columns: string[], widths: number[]) => {
      let header = `${colors.brightWhite}${box.tl}`;
      columns.forEach((col, i) => {
        const padding = widths[i] - col.length;
        header += `${col}${' '.repeat(padding)}${i < columns.length - 1 ? box.t : ''}`;
      });
      header += `${box.tr}${colors.reset}\n`;
      
      // Separator line
      let separator = `${colors.dim}${box.l}`;
      widths.forEach((width, i) => {
        separator += box.h.repeat(width);
        if (i < widths.length - 1) separator += box.cross;
      });
      separator += `${box.r}${colors.reset}`;
      
      return header + separator;
    },
    
    row: (data: string[], widths: number[], colors?: string[]) => {
      let row = `${colors?.dim || colors.dim}${box.v}`;
      data.forEach((cell, i) => {
        const padding = widths[i] - cell.length;
        const cellColor = colors?.[i] || '';
        row += `${cellColor}${cell}${colors.reset}${' '.repeat(padding)}${colors.dim}${box.v}`;
      });
      return row + colors.reset;
    },
    
    footer: (widths: number[]) => {
      let footer = `${colors.dim}${box.bl}`;
      widths.forEach((width, i) => {
        footer += box.h.repeat(width);
        if (i < widths.length - 1) footer += box.b;
      });
      footer += `${box.br}${colors.reset}`;
      return footer;
    }
  },
  
  // Trading specific displays
  trading: {
    // Buy/Sell order display
    order: (side: 'BUY' | 'SELL', token: string, amount: number, price: number, pnl?: number) => {
      const sideColor = side === 'BUY' ? colors.brightGreen : colors.brightRed;
      const sideEmoji = side === 'BUY' ? '🟢' : '🔴';
      const pnlText = pnl !== undefined ? ` | P&L: ${monitor.currency(pnl)}` : '';
      
      return `${sideEmoji} ${sideColor}${side}${colors.reset} ${monitor.bold(token.substring(0,8))} | ` +
             `Amount: ${monitor.highlight(amount.toFixed(6))} | ` +
             `Price: ${monitor.currency(price, false)}${pnlText}`;
    },
    
    // Position summary
    position: (token: string, balance: number, value: number, pnl?: number, pnlPct?: number) => {
      const pnlText = pnl !== undefined && pnlPct !== undefined ? 
        ` | P&L: ${monitor.currency(pnl)} (${monitor.percentage(pnlPct)})` : '';
      
      return `🔸 ${monitor.bold(token.substring(0,8))} | ` +
             `Balance: ${monitor.highlight(balance.toFixed(6))} | ` +
             `Value: ${monitor.currency(value, false)}${pnlText}`;
    },
    
    // Performance metrics
    performance: (label: string, value: number, isPercentage: boolean = false) => {
      const formatted = isPercentage ? monitor.percentage(value) : monitor.currency(value);
      return `${monitor.dim(label.padEnd(15))}${colors.reset} ${formatted}`;
    }
  },
  
  // Risk and security displays
  security: {
    // Risk level indicator
    riskLevel: (level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') => {
      const colors = {
        LOW: colors.brightGreen,
        MEDIUM: colors.brightYellow,
        HIGH: colors.brightRed,
        CRITICAL: colors.bgBrightRed + colors.brightWhite
      };
      return `${colors[level]}${level}${colors.reset}`;
    },
    
    // Warning messages
    warning: (message: string, level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'MEDIUM') => {
      const emoji = level === 'CRITICAL' ? '🚨' : level === 'HIGH' ? '⚠️' : '⚠️';
      const color = level === 'CRITICAL' ? colors.bgBrightRed + colors.brightWhite : 
                   level === 'HIGH' ? colors.brightRed : colors.brightYellow;
      return `${emoji} ${color}${message}${colors.reset}`;
    },
    
    // Success messages
    success: (message: string) => {
      return `✅ ${colors.brightGreen}${message}${colors.reset}`;
    }
  },
  
  // System status displays
  system: {
    // Status indicators
    status: (service: string, status: 'ONLINE' | 'OFFLINE' | 'WARNING' | 'ERROR') => {
      const indicators = {
        ONLINE: { emoji: '✅', color: colors.brightGreen },
        OFFLINE: { emoji: '❌', color: colors.brightRed },
        WARNING: { emoji: '⚠️', color: colors.brightYellow },
        ERROR: { emoji: '🚨', color: colors.brightRed }
      };
      const { emoji, color } = indicators[status];
      return `${emoji} ${color}${service}${colors.reset}`;
    },
    
    // Timestamp formatting
    timestamp: (date: Date = new Date()) => {
      return `${colors.dim}${date.toLocaleTimeString()}${colors.reset}`;
    },
    
    // Cycle counter
    cycle: (cycleNumber: number, mode: string = 'SCANNING') => {
      return `${colors.brightMagenta}Cycle #${cycleNumber}${colors.reset} | ${colors.brightCyan}${mode}${colors.reset}`;
    }
  },
  
  // Portfolio displays
  portfolio: {
    // Balance display
    balance: (label: string, amount: number, currency: string = 'USD') => {
      const formatted = currency === 'USD' ? monitor.currency(amount, false) : 
                       `${amount.toFixed(6)} ${currency}`;
      return `${monitor.dim(label.padEnd(15))}${colors.reset} ${formatted}`;
    },
    
    // P&L display
    pnl: (label: string, amount: number, percentage?: number) => {
      const amountText = monitor.currency(amount);
      const percentText = percentage !== undefined ? ` (${monitor.percentage(percentage)})` : '';
      return `${monitor.dim(label.padEnd(15))}${colors.reset} ${amountText}${percentText}`;
    }
  },
  
  // Clear screen and cursor control
  clear: () => {
    return '\x1b[2J\x1b[H';
  },
  
  // Cursor positioning
  cursor: {
    home: () => '\x1b[H',
    move: (x: number, y: number) => `\x1b[${y};${x}H`,
    up: (n: number = 1) => `\x1b[${n}A`,
    down: (n: number = 1) => `\x1b[${n}B`,
    right: (n: number = 1) => `\x1b[${n}C`,
    left: (n: number = 1) => `\x1b[${n}D`
  }
};

export default monitor;
