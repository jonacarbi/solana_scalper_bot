/**
 * Jest test setup for notification reliability tests
 */

// Mock getAllBalances to prevent real RPC calls during tests
jest.mock('../src/executor.js', () => ({
  getAllBalances: jest.fn().mockResolvedValue({
    usdc: 100.0,
    sol: 0.01,
    totalUSD: 100.5
  })
}));

// Suppress console logs during tests unless explicitly needed
const originalConsoleLog = console.log;
beforeEach(() => {
  if (!process.env.VERBOSE_TESTS) {
    console.log = jest.fn();
  }
});

afterEach(() => {
  if (!process.env.VERBOSE_TESTS) {
    console.log = originalConsoleLog;
  }
});

// Global test utilities
(global as any).testUtils = {
  delay: (ms: number) => new Promise(resolve => setTimeout(resolve, ms)),
  timestamp: () => Date.now()
};

