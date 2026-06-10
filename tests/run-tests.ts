#!/usr/bin/env node

/**
 * Simple test runner for the notification reliability tests
 * Runs tests and shows results without Jest complexity
 */

import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple test framework
class TestRunner {
  private tests: Array<{ name: string; fn: () => Promise<void> }> = [];
  private beforeEachFn?: () => Promise<void>;
  private afterEachFn?: () => Promise<void>;

  describe(name: string, fn: () => void) {
    console.log(`\n📋 ${name}`);
    fn();
  }

  test(name: string, fn: () => Promise<void>) {
    this.tests.push({ name, fn });
  }

  beforeEach(fn: () => Promise<void>) {
    this.beforeEachFn = fn;
  }

  afterEach(fn: () => Promise<void>) {
    this.afterEachFn = fn;
  }

  expect(actual: any) {
    return {
      toBe: (expected: any) => {
        if (actual !== expected) {
          throw new Error(`Expected ${actual} to be ${expected}`);
        }
      },
      toBeNull: () => {
        if (actual !== null) {
          throw new Error(`Expected ${actual} to be null`);
        }
      },
      not: {
        toBeNull: () => {
          if (actual === null) {
            throw new Error(`Expected ${actual} not to be null`);
          }
        }
      }
    };
  }

  async run() {
    let passed = 0;
    let failed = 0;

    for (const test of this.tests) {
      try {
        if (this.beforeEachFn) await this.beforeEachFn();
        
        await test.fn();
        
        if (this.afterEachFn) await this.afterEachFn();
        
        console.log(`  ✅ ${test.name}`);
        passed++;
      } catch (error) {
        console.log(`  ❌ ${test.name}`);
        console.log(`     ${error instanceof Error ? error.message : String(error)}`);
        failed++;
        
        if (this.afterEachFn) {
          try {
            await this.afterEachFn();
          } catch (e) {
            console.log(`     Cleanup error: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }
    }

    console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);
    return failed === 0;
  }
}

// Global test functions
const runner = new TestRunner();
(global as any).describe = runner.describe.bind(runner);
(global as any).test = runner.test.bind(runner);
(global as any).beforeEach = runner.beforeEach.bind(runner);
(global as any).afterEach = runner.afterEach.bind(runner);
(global as any).expect = runner.expect.bind(runner);

async function runTests() {
  console.log('🧪 Running Notification Reliability Tests');
  console.log('=========================================');

  try {
    // Import and run the test
    await import('./notifications_exactly_once.spec.js');
    
    const success = await runner.run();
    process.exit(success ? 0 : 1);
  } catch (error) {
    console.error('❌ Test runner failed:', error);
    process.exit(1);
  }
}

runTests();

