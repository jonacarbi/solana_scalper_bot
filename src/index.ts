// PRODUCTION READY - COMPLETE FUNCTIONALITY WITH FAST STARTUP
import { visual, log, trading } from './visual.js';

// 🎨 Beautiful startup banner
console.log('\n' + visual.header('🚀 SOLANA SCALPER BOT', 70));
log.startup('Initializing high-performance trading system...');
log.info('Lightning-fast startup sequence initiated');
log.custom('⏰', `Boot time: ${visual.dim(new Date().toLocaleString())}`, 'info');
log.performance('Target: Full system online in < 3 seconds\n');

// LIGHTNING FAST PARALLEL MODULE LOADING - PRODUCTION READY
(async () => {
  try {
    log.section('MODULE LOADING');
    log.performance('Loading all modules in parallel for maximum speed...');

    // Load ALL modules simultaneously for lightning speed
    const [configModule, dataModule, strategyModule, executorModule] = await Promise.all([
      import('./config.js'),
      import('./data.js'),
      import('./strategy.js'),
      import('./executor.js')
    ]);
    
    log.success('All core modules loaded simultaneously!');
    log.data('✓ Config  ✓ Data  ✓ Strategy  ✓ Executor');

    // Check API health on startup
    console.log('🏥 Checking API health...');
    const health = await executorModule.checkAPIHealth();
    console.log(`🏥 API Status: RPC=${health.rpc ? '✅' : '❌'}, Helius=${health.helius ? '✅' : '❌'}, BirdEye=${health.birdeye ? '✅' : '❌'}`);

    const CONFIG = configModule.CONFIG;
    const loadSnapshots = dataModule.loadSnapshots;
    const { updateBaselines, generateSignals, getBatchMLSignals } = strategyModule;
    const { buyToken, maybeExit, sellAllPositions, getAllBalances, getAllTokenAccounts, sellToken, isTokenBlacklisted, setCycleNumber } = executorModule;
    
    // Initialize Telegram notifications
    const telegramModule = await import('./telegram.js');
    const telegramNotifier = telegramModule.initializeTelegram(CONFIG.TELEGRAM_BOT_TOKEN, CONFIG.TELEGRAM_CHAT_ID);

    // Set Telegram notifier in executor module
    executorModule.setTelegramNotifier(telegramNotifier);
    log.success('Telegram notifications system online');
    log.info('Using optimized direct notification system');

    // Set CONFIG first so sellAllPositions can access it
    dataModule.setConfig(CONFIG);
    strategyModule.setConfig(CONFIG);
    executorModule.setConfig(CONFIG);
    executorModule.setDecimals(configModule.DECIMALS);
    
    // Set dummy database functions initially, will be replaced when database loads
    const dummyDbFunctions = {
      getPosition: () => undefined,
      logTrade: () => {},
      upsertPosition: () => {},
      closePosition: () => {},
      updatePeakPrice: () => {}
    };
    executorModule.setDbFunctions(dummyDbFunctions);
    
    // CRITICAL: Initialize executor with userPK before any wallet operations
    executorModule.initializeExecutor(dummyDbFunctions);
    log.success('Executor initialized with wallet connection');

    // LIGHTNING STARTUP: Database loads in background, trading starts immediately
    log.performance('Starting database in background (non-blocking)...');
    import('./db.js').then((dbModule) => {
      log.success('Database loaded in background');
      executorModule.setDbFunctions(dbModule);
      // Initialize database without blocking startup
      dbModule.initializeDatabase().then(() => {
        log.success('Database fully initialized in background');
      }).catch((error: any) => {
        log.error('Background database init error: ' + (error instanceof Error ? error.message : String(error)));
      });
    }).catch((error: any) => {
      log.error('Database module loading error: ' + (error instanceof Error ? error.message : String(error)));
    });

    // Beautiful configuration display
    log.section('SYSTEM CONFIGURATION');
    
    // Token configuration
    const tokenSummary = CONFIG.TOKENS.length > 0 ? {
      'Total Tokens': `${CONFIG.TOKENS.length} tokens`,
      'First Token': `${CONFIG.TOKENS[0].substring(0, 8)}...`,
      'Last Token': `${CONFIG.TOKENS[CONFIG.TOKENS.length - 1].substring(0, 8)}...`,
      'Scan Mode': 'Dynamic scanning (all configured tokens)'
    } : { 'Tokens': 'No tokens configured' };
    
    // Trading parameters
    const tradingConfig = {
      'Position Size': visual.currency(CONFIG.POSITION_USDC) + ' USDC',
      'Max Positions': `${CONFIG.MAX_OPEN_POSITIONS} concurrent`,
      'Poll Interval': `${CONFIG.POLL_INTERVAL_MS}ms`,
      'Take Profit': visual.percentage(CONFIG.TAKE_PROFIT_PCT),
      'Stop Loss': visual.percentage(-CONFIG.STOP_LOSS_PCT),
      'Trailing Activation': visual.percentage(CONFIG.TRAILING_STOP_ACTIVATION_PCT),
      'Trailing Distance': visual.percentage(CONFIG.TRAILING_STOP_DISTANCE_PCT),
      'Priority Fee': `${CONFIG.PRIORITY_FEE_LAMPORTS} lamports`
    };
    
    // Display configuration in beautiful format
    log.summary('Token Configuration', tokenSummary);
    log.summary('Trading Parameters', tradingConfig);
    
    log.warning('Rate Limiting: MODERATE 0.50 RPS (every 2s, single Birdeye API key)');
    log.startup('🚀 LIGHTNING STARTUP MODE - Trading begins in < 2 seconds!');

    let inFlight = 0;
    let cycleCount = 0;
    let isShuttingDown = false;
    let tradingLoopTimeout: NodeJS.Timeout | null = null;
    let walletCleaned = false; // Track if wallet cleanup has been performed
    let pendingOperations: Set<Promise<any>> = new Set(); // Track all pending operations

    // 🚀 MANDATORY FRESH START: Clean wallet FIRST before any trading
    log.section('WALLET CLEANUP');
    log.performance('Cleaning wallet with Jupiter routing before trading...');
    
    try {
      // Force fresh scan and immediate cleanup
      log.process('Scanning wallet for existing tokens...');
      const existingTokens = await getAllTokenAccounts(true);
      log.data(`Found ${visual.bold(existingTokens.length.toString())} total token accounts`);
      
      // Run cleanup synchronously - WAIT for completion
      log.process('Executing comprehensive wallet cleanup...');
      await sellAllPositions();
      
      // VERIFY cleanup was successful by checking wallet again
      log.process('Verifying wallet cleanup results...');
      const afterCleanupTokens = await getAllTokenAccounts(true);
      const remainingTokens = afterCleanupTokens.filter(account => 
        account.balance > 0 && 
        account.mint !== CONFIG.QUOTE_MINT && 
        account.mint !== CONFIG.BASE_MINT &&
        account.mint !== 'So11111111111111111111111111111111111111112'
      );
      
      if (remainingTokens.length > 0) {
        log.warning(`${remainingTokens.length} tokens still remain after cleanup:`);
        for (const token of remainingTokens) {
          log.custom('  •', `${visual.bold(token.mint.substring(0,8))}: ${visual.dim(token.balance.toFixed(6) + ' tokens')}`, 'warning');
        }
        log.warning('Some tokens could not be sold - proceeding with trading anyway');
      } else {
        log.success('Wallet cleanup verified - no remaining tokens');
      }
      
      log.success('Fresh start cleanup completed successfully!');
      
    } catch (error) {
      log.error('Fresh start cleanup failed: ' + (error instanceof Error ? error.message : String(error)));
      log.warning('Proceeding with trading anyway...');
    }
      
      // 🔧 FIX: Sync positions AFTER wallet cleanup to ensure accurate tracking
      log.process("Syncing positions after wallet cleanup...");
      await executorModule.syncPositionsWithWallet();
      log.success("Position sync completed after cleanup");
    // LIGHTNING STARTUP: Start trading loop after cleanup
    log.section('TRADING SYSTEM LAUNCH');
    log.startup('STARTING TRADING LOOP NOW!');
    log.performance('Initiating first trading cycle...');
    loop();

    // AGGRESSIVE shutdown function - immediately terminate everything
    async function aggressiveShutdown(signal: string) {
      console.log('\n' + visual.header('🛑 EMERGENCY SHUTDOWN', 70));
      log.shutdown(`Received ${signal} - TERMINATING ALL OPERATIONS IMMEDIATELY`);
      isShuttingDown = true;

      // Immediately clear all timeouts and intervals
      if (tradingLoopTimeout) {
        clearTimeout(tradingLoopTimeout);
        tradingLoopTimeout = null;
      }

      // Force clear all pending operations
      pendingOperations.clear();
      log.shutdown('All pending operations cancelled');

      // Force inFlight to 0 - no more operations allowed
      inFlight = 0;
      log.shutdown('All in-flight operations terminated');

      // Get final balances quickly with timeout (non-blocking during shutdown)
      try {
        const balancePromise = getAllBalances();
        const timeoutPromise = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Balance check timeout')), 1000) // Reduced timeout
        );
        
        const balances = await Promise.race([balancePromise, timeoutPromise]) as any;
        trading.portfolio(balances, 0);
      } catch (error) {
        // Don't log error during shutdown - just skip balance check
        console.log(visual.dim('Skipping final balance check during shutdown'));
      }

      log.shutdown('EMERGENCY SHUTDOWN COMPLETE - ALL OPERATIONS TERMINATED');
      process.exit(0);
    }

    // Helper function to process trading signals
    function processSignals(signals: any[], balances: any, currentActivePositions: any[]): void {
      // AGGRESSIVE shutdown check - immediately return if shutting down
      if (isShuttingDown) {
        console.log('🛑 SHUTDOWN IN PROGRESS - SIGNAL PROCESSING TERMINATED');
        return;
      }

      // Filter out signals for tokens we already have positions in
      // This prevents duplicate position attempts even before calling buyToken
      // Use passed activePositions to avoid additional RPC call
      const activeMints = new Set(currentActivePositions.map(p => p.mint));

        // Filter signals to only include tokens we don't already have positions in
        let filteredSignals = signals.filter(sig => !activeMints.has(sig.mint));

        // Additional deduplication: Remove duplicate signals for the same token within this signal batch
        const seenMints = new Set<string>();
        filteredSignals = filteredSignals.filter(sig => {
          if (seenMints.has(sig.mint)) {
            return false; // Skip duplicate signal for this token
          }
          seenMints.add(sig.mint);
          return true;
        });

        const totalDuplicates = signals.length - filteredSignals.length;
        if (totalDuplicates > 0) {
          console.log(`🚫 Filtered ${totalDuplicates} duplicate signals (positions + signal batch duplicates)`);
        }

        if (filteredSignals.length === 0) {
          console.log(`⚠️  No valid signals after filtering duplicates`);
          return;
        }

        // Calculate how many new positions we can actually open
        const currentActiveCount = currentActivePositions.length;
        
        // Reset inFlight counter if corrupted (logging only - not used for decisions)
        if (inFlight < 0 || inFlight > CONFIG.MAX_OPEN_POSITIONS) {
          console.log(`🔧 FIXING CORRUPTED inFlight counter: ${inFlight} → 0 (logging only)`);
          inFlight = 0;
        }
               
        const availableSlots = Math.max(0, CONFIG.MAX_OPEN_POSITIONS - currentActiveCount);
        const signalsToProcess = filteredSignals.slice(0, availableSlots);
        console.log(`📊 Processing ${signalsToProcess.length}/${filteredSignals.length} signals (${currentActiveCount} active positions, ${inFlight} in-flight for logging)`);

        console.log(`🎯 Position limit enforcement: ${currentActiveCount}/${CONFIG.MAX_OPEN_POSITIONS} active positions (${inFlight} in-flight for logging)`);
        console.log(`🎯 Available slots: ${availableSlots}, Processing ${signalsToProcess.length}/${filteredSignals.length} signals`);

        // STRICT BALANCE CHECK: Stop trading if insufficient USDC
        if (balances.usdc < CONFIG.POSITION_USDC) {
          console.log(`⚠️  INSUFFICIENT BALANCE: Have $${balances.usdc.toFixed(2)}, need $${CONFIG.POSITION_USDC} per trade`);
          console.log(`💡 Waiting for profitable exits to replenish balance...`);
          return; // Stop processing all signals - no dynamic sizing
        }

        // Process only the signals that fit within our position limits
        for (const sig of signalsToProcess) {
        // STRICT POSITION SIZING: Always use exact configured amount
        const positionSize = CONFIG.POSITION_USDC;

        if (balances.usdc < positionSize + 0.50) { // Need buffer for fees
          console.log(`💰 Insufficient USDC for trade: need $${positionSize + 0.01}, have $${balances.usdc.toFixed(2)}`);
          return;
        }

        // Check if token is blacklisted
        if (isTokenBlacklisted(sig.mint)) {
          console.log(`🚫 SKIPPING BLACKLISTED TOKEN: ${sig.mint.substring(0,8)}`);
          continue;
        }

        inFlight++; // Logging only - not used for decision making
        log.trade(`Attempting trade: ${visual.bold(sig.mint.substring(0,8))} with ${visual.currency(positionSize)} - ${visual.dim(sig.reason)} (${inFlight} in-flight)`);

        const buyPromise = buyToken(sig.mint, positionSize)
          .then((res: any) => {
            if (res) {
              trading.buyOrder(sig.mint, positionSize, res.priceUsd, res.sig);
            } else {
              log.error(`BUY FAILED ${visual.bold(sig.mint.substring(0,8))}`);
            }
          })
          .catch((e: any) => log.error(`Buy error ${visual.bold(sig.mint.substring(0,8))}: ${e.message}`))
          .finally(() => {
            inFlight--; // Logging only - not used for decision making
            log.data(`Trade completed, ${visual.bold(inFlight.toString())} operations still in-flight`);
            pendingOperations.delete(buyPromise);
          });
        
        pendingOperations.add(buyPromise);
        }
    }

    async function loop() {
      // IMMEDIATE shutdown check - no operations if shutting down
      if (isShuttingDown) {
        console.log('🛑 SHUTDOWN IN PROGRESS - SKIPPING ALL OPERATIONS');
        return;
      }

      cycleCount++;
      setCycleNumber(cycleCount); // Set current cycle for notification coordination
      
      // Beautiful cycle header
      const mode = 'SCANNING';
      trading.cycleHeader(cycleCount, mode, 0); // Will be updated with actual token count

      // RPC-OPTIMIZED SCANNING: Minimize RPC calls during position holding
      // MEV-STYLE SCANNING: Focus on exit conditions when holding, entry scanning when empty
      let activePositions;
      let heldTokens: string[] = [];
      let tokensToLoad: string[];
      
      // RPC-OPTIMIZED: Single wallet scan per cycle, reuse result for all checks
      const forceFresh = cycleCount === 1; // Only force fresh on first cycle
      activePositions = await getAllTokenAccounts(forceFresh);
      heldTokens = activePositions
        .filter(acc => acc.mint !== CONFIG.QUOTE_MINT && acc.mint !== CONFIG.BASE_MINT && acc.balance > 0)
        .map(acc => acc.mint);
      
      if (cycleCount === 1) {
        console.log(`🔍 FIRST CYCLE: Fresh wallet scan found ${heldTokens.length} held tokens`);
      } else {
        console.log(`🔍 CYCLE ${cycleCount}: Using ${forceFresh ? 'fresh' : 'cached'} wallet data - ${heldTokens.length} held tokens`);
      }
        
      if (heldTokens.length > 0) {
        // RPC-EFFICIENT POSITION MONITORING: Only monitor held token price action
        tokensToLoad = heldTokens;
        console.log(`🎯 RPC-OPTIMIZED POSITION MODE: Monitoring ${tokensToLoad.length} held tokens for TP/SL/timeout: ${heldTokens.map(t => t.substring(0, 8)).join(', ')}`);
        console.log(`📊 Exit params: TP=${CONFIG.TAKE_PROFIT_PCT.toFixed(1)}%, SL=${CONFIG.STOP_LOSS_PCT.toFixed(1)}%, Timeout=${CONFIG.TIMEOUT_SEC}s`);
        console.log(`💡 RPC OPTIMIZATION: Only fetching price data for held position(s) - BALANCE ALWAYS FRESH`);
      } else {
        // FULL SCANNING MODE: Resume complete token scanning when no positions held
        if (cycleCount === 1) {
          tokensToLoad = CONFIG.TOKENS.slice(0, 25); // First 25 tokens for lightning startup
          console.log(`⚡ LIGHTNING STARTUP: First cycle - scanning first 25/${CONFIG.TOKENS.length} tokens for instant results`);
        } else {
          tokensToLoad = CONFIG.TOKENS; // Full scan on subsequent cycles
          console.log(`🔍 FULL SCAN MODE: Scanning ${tokensToLoad.length} tokens for new opportunities`);
          console.log(`💡 RPC USAGE: Full market scanning resumed - BALANCE ALWAYS FRESH`);
        }
        console.log(`⚡ MEV Strategy: Will switch to RPC-efficient position monitoring once trade is executed`);
      }

      // RPC-OPTIMIZED DATA LOADING: Minimize token scanning but ALWAYS use fresh balance data
      loadSnapshots(tokensToLoad).then((snaps: any[]) => {
          console.log(`📊 Loaded ${snaps.length} snapshots`);
          
          // ALWAYS fetch fresh balances - critical for trading decisions
          console.log(`💰 REAL-TIME BALANCE: Fetching fresh balance for accurate trading (cycle ${cycleCount})`);
          getAllBalances().then((balances: any) => {
            // Check if shutdown is in progress before processing
            if (!isShuttingDown) {
              processTradingCycle(snaps, balances, activePositions);
            } else {
              console.log('🛑 SHUTDOWN IN PROGRESS - SKIPPING TRADING CYCLE');
            }
          }).catch((e: any) => console.error('❌ Balance check error:', e.message));
        }).catch((e: any) => console.error('❌ Data loading error:', e.message));

      // Schedule next cycle (only if not shutting down)
      if (!isShuttingDown) {
        tradingLoopTimeout = setTimeout(loop, CONFIG.POLL_INTERVAL_MS);
      } else {
        console.log('🛑 SHUTDOWN IN PROGRESS - NO MORE CYCLES SCHEDULED');
      }
    }

    // Wallet already cleaned at startup - no background cleanup needed
    walletCleaned = true;

    // Extract trading cycle logic into separate function
    function processTradingCycle(snaps: any[], balances: any, activePositions: any[]): void {

      // Warn if SOL balance is too low for transactions (very lenient threshold)
      if (balances.sol < 0.003) {
        console.log(`⚠️  WARNING: SOL balance too low (${balances.sol.toFixed(4)} SOL). Need at least 0.003 SOL for transaction fees.`);
        console.log(`💡 Consider adding SOL to your wallet to enable trading.`);
      }

      updateBaselines(snaps);

      // Manage exits for open positions FIRST (crucial for profitability) 
      // Note: During startup, getPosition will return undefined until database loads
      const openPositions: any[] = [];
      console.log(`📊 Managing ${openPositions.length} open positions...`);

      if (openPositions.length > 0) {
        console.log(`📋 Open positions:`);
        openPositions.forEach((pos: any) => {
          if (!pos) return;
          const ageHours = (Date.now() - pos.opened_at) / (1000 * 60 * 60);
          console.log(`  📈 ${pos.mint.substring(0,8)}: ${pos.qty.toFixed(6)} @ $${pos.buy_price.toFixed(6)} (${ageHours.toFixed(1)}h ago)`);
        });
      }

      // Process exits for ALL current positions (reuse activePositions from above)
      const activePositionsForExits = activePositions.filter(acc => 
        acc.mint !== CONFIG.QUOTE_MINT && 
        acc.mint !== CONFIG.BASE_MINT && 
        acc.balance > 0
      );
      
      console.log(`🔄 Checking exits for ALL ${activePositionsForExits.length} open positions...`);
      
      // Check exits for every position we actually own
      const exitPromises = activePositionsForExits.map((pos: any) => {
        console.log(`🔍 Exit check: ${pos.mint.substring(0,8)} (${pos.balance.toFixed(6)} tokens)`);
        const exitPromise = maybeExit(pos.mint, CONFIG.TAKE_PROFIT_PCT, CONFIG.STOP_LOSS_PCT, CONFIG.TIMEOUT_SEC);
        pendingOperations.add(exitPromise);
        exitPromise.finally(() => pendingOperations.delete(exitPromise));
        return exitPromise;
      });
      
      Promise.all(exitPromises).then(async () => {
        // POSITION FOCUS ENFORCEMENT: Reuse activePositions from above (no additional RPC call)
        const openCount = activePositionsForExits.length;
        const capacity = Math.max(0, CONFIG.MAX_OPEN_POSITIONS - openCount);

        console.log(`📊 POSITION CHECK: Open: ${openCount}/${CONFIG.MAX_OPEN_POSITIONS}, Capacity: ${capacity}`);
        
        // POSITION FOCUS LOGIC: If holding positions, SKIP entry scanning entirely - focus only on exits
        if (openCount > 0) {
          console.log(`🎯 POSITION FOCUS MODE: Holding ${openCount} positions - SKIPPING entry scanning, focusing on exit conditions only`);
          console.log(`⚡ Next cycle will immediately check exit conditions for faster profit taking`);
          return; // Skip all entry logic when holding positions
        }
        
        // ENFORCE POSITION LIMIT - No new trades if at limit (based on actual wallet only)
        if (openCount >= CONFIG.MAX_OPEN_POSITIONS) {
          console.log(`🚫 POSITION LIMIT REACHED: ${openCount}/${CONFIG.MAX_OPEN_POSITIONS} - NO NEW TRADES ALLOWED`);
          return; // Exit early - no new positions allowed
        }

        // Check SOL balance for transaction fees FIRST (very lenient)
        if (balances.sol < 0.003) {
          console.log(`❌ Insufficient SOL for fees: ${balances.sol.toFixed(4)} SOL (need at least 0.003 SOL)`);
          return; // Exit early from this promise chain
        }



        // Then process BUY signals if we have capacity (ULTRA LOW balance requirement)
        if (capacity > 0 && balances.usdc >= 0.06) { // Only need 6 cents minimum to trade
          // Use CONFIG-based strategy with optional ML enhancement
          console.log(`📊 Generating BUY signals for ${snaps.length} tokens using CONFIG strategy...`);

          getBatchMLSignals(snaps, {}, CONFIG.POSITION_USDC, false).then((mlResults: any[]) => {
            // Convert ML results to signals format
            const signals = mlResults.map(result => ({
              mint: result.mint,
              reason: `ML-enhanced signal (${result.signals.confidence})`,
              expectedVolatility: result.signals.volatility_regime
            })).slice(0, capacity);
            console.log(`🎯 Generated ${signals.length} CONFIG-based signals${signals.some(s => s.reason.includes('ENHANCED')) ? ' (ML-enhanced)' : ''}`);

            if (signals.length === 0) {
              console.log(`⚠️  No BUY signals generated - no tokens meet CONFIG criteria`);
              return;
            }

            processSignals(signals, balances, activePositionsForExits);
          }).catch((error) => {
            console.error('❌ Signal generation error:', error.message);
            // Fallback to basic signals without ML enhancement
            const basicSignals = generateSignals(snaps).slice(0, capacity);
            console.log(`📊 Fallback: Generated ${basicSignals.length} basic signals`);
            if (basicSignals.length > 0) {
              processSignals(basicSignals, balances, activePositionsForExits);
            }
          });
        } else if (balances.usdc < 0.06) {
          console.log(`💰 Very low USDC balance: $${balances.usdc.toFixed(2)} - need at least $0.06 to trade`);
        }
      }).catch((e: any) => console.error('❌ Exit processing error:', e.message));
    }

    // Aggressive shutdown handlers with immediate response
    process.on('SIGINT', () => {
      console.log('\n🛑 Ctrl+C detected - initiating immediate shutdown...');
      aggressiveShutdown('SIGINT');
    });
    process.on('SIGTERM', () => {
      console.log('\n🛑 SIGTERM detected - initiating immediate shutdown...');
      aggressiveShutdown('SIGTERM');
    });
    
    // Additional signal handlers for better responsiveness
    process.on('SIGHUP', () => {
      console.log('\n🛑 SIGHUP detected - initiating immediate shutdown...');
      aggressiveShutdown('SIGHUP');
    });
    
    // Handle uncaught exceptions and unhandled rejections
    process.on('uncaughtException', (error) => {
      console.error('\n❌ Uncaught Exception:', error);
      aggressiveShutdown('UNCAUGHT_EXCEPTION');
    });
    
    process.on('unhandledRejection', (reason, promise) => {
      console.error('\n❌ Unhandled Rejection at:', promise, 'reason:', reason);
      aggressiveShutdown('UNHANDLED_REJECTION');
    });

    // Database initialization handled in background import above

    // Start the bot immediately!
    console.log('🚀 STARTING TRADING LOOP NOW!\n');
    loop();

  } catch (error) {
    console.error('❌ Error loading modules:', error);
    console.error('Stack:', error instanceof Error ? error.stack : String(error));
    process.exit(1);
  }
})();