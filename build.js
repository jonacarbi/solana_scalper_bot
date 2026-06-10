#!/usr/bin/env node

import esbuild from 'esbuild';
import path from 'path';

const isProduction = process.env.NODE_ENV === 'production';
const isWatch = process.argv.includes('--watch');

const config = {
  entryPoints: [
    'src/index.ts',
    'src/config.ts', 
    'src/data.ts',
    'src/db.ts',
    'src/executor.ts',
    'src/jito.ts',
    'src/strategy.ts',
    'src/telegram.ts',
    'src/types.ts',
    'src/monitor-visual.ts',
    // RELIABLE_NOTIFICATIONS support
    'models/trade.ts',
    'models/outbox.ts',
    'lib/tradeStateMachine.ts',
    'lib/notificationQueue.ts',
    'workers/notificationWorker.ts'
  ],
  bundle: false, // Don't bundle - keep separate files for easier debugging
  outdir: 'dist',
  format: 'esm', // ES modules to match your tsconfig
  platform: 'node',
  target: 'node18',
  sourcemap: !isProduction,
  minify: isProduction,
  keepNames: true,
  // Remove external since we're not bundling
  define: {
    'process.env.NODE_ENV': `"${process.env.NODE_ENV || 'development'}"`
  },
  logLevel: 'info'
};

async function build() {
  try {
    console.log('🚀 Building with esbuild...');
    const start = Date.now();
    
    if (isWatch) {
      const context = await esbuild.context(config);
      await context.watch();
      console.log('👀 Watching for changes...');
    } else {
      await esbuild.build(config);
      const duration = Date.now() - start;
      console.log(`✅ Build completed in ${duration}ms`);
    }
  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

build();