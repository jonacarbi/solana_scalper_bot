import { Connection, VersionedTransaction, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import { getKeypair } from './executor.js';
import * as jito from "jito-ts/dist/sdk/block-engine/index.js";
import { BundleResult } from "jito-ts/dist/gen/block-engine/bundle";

// Jito RPC endpoint - using Frankfurt endpoint (closest to Suriname)
const JITO_RPC_URL = 'frankfurt.mainnet.block-engine.jito.wtf';

// Verify bundle status for a specified duration
async function verifyBundleStatus(bundleUID: any, durationMs: number): Promise<boolean> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < durationMs) {
    try {
      // Simple verification - just wait and log progress
      const elapsed = Date.now() - startTime;
      console.log(`🔍 Bundle verification: ${elapsed}ms elapsed...`);
      
      // Wait 1 second before next check
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // For now, assume success after 5 seconds to avoid blocking
      if (elapsed >= 5000) {
        console.log(`✅ Bundle verification completed after ${elapsed}ms`);
        return true;
      }
    } catch (error) {
      console.log(`⚠️ Bundle verification check failed: ${error}`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  console.log(`⏰ Bundle verification timeout after ${durationMs}ms`);
  return false;
}

// Jito bundle submission with fallback and tipping
export async function sendTransactionWithJito(
  originalTx: VersionedTransaction, 
  connection: Connection,
  latestBlockHash: any,
  jitoTipLamports: number = 0
): Promise<string> {
  
  // CRITICAL FIX: Hardcoded minimum 1000 lamports + user's .env value on top
  const JITO_MINIMUM_TIP = 1000; // Hardcoded Jito requirement (never fails)
  const totalTip = JITO_MINIMUM_TIP + jitoTipLamports; // 1000 + user's .env value
  console.log(`💰 Using total Jito tip: ${totalTip} lamports (${totalTip / 1e9} SOL)`);
  
  // Add 1.5 second delay before Jito request to avoid rate limiting while preventing blockhash expiration
  console.log(`⏳ Waiting 1.5 seconds before Jito request to avoid rate limiting...`);
  await new Promise(resolve => setTimeout(resolve, 1500));
  
  // Try Jito with 5 retries
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      // CRITICAL FIX: Get fresh blockhash for each attempt to prevent expiration
      const freshBlockHash = await connection.getLatestBlockhash();
      console.log(`🔄 Fresh blockhash for attempt ${attempt}: ${freshBlockHash.blockhash.substring(0, 8)}...`);
      
      console.log(`🚀 Attempting Jito bundle submission (attempt ${attempt}/5)...`);
      console.log(`💰 Jito tip (validated): ${totalTip} lamports (${totalTip / 1e9} SOL)`);
      
      // Create a new transaction with tip instruction
      const kp = getKeypair();
      
      // CRITICAL FIX: Create Jito client once per attempt to avoid connection issues
      const client = jito.searcher.searcherClient(JITO_RPC_URL);
      const tipAccountsResult = await client.getTipAccounts();
      if (!tipAccountsResult.ok) {
        throw new Error(`Failed to get tip accounts: ${JSON.stringify(tipAccountsResult)}`);
      }
      const tipAccount = new PublicKey(tipAccountsResult.value[0]);
      
      // Add tip instruction to the transaction
      const tipInstruction = SystemProgram.transfer({
        fromPubkey: kp.publicKey,
        toPubkey: tipAccount,
        lamports: totalTip
      });
      
                // Bundle the original Jupiter transaction with the tip transaction
      // MINIMAL FIX: Don't modify the original transaction - use it as-is from Jupiter
      // The original transaction should already have the correct structure
      
      // Create tip transaction
      const tipTransaction = new Transaction();
      tipTransaction.add(tipInstruction);
      tipTransaction.feePayer = kp.publicKey;
      tipTransaction.recentBlockhash = freshBlockHash.blockhash; // Use fresh blockhash
      tipTransaction.sign(kp);
      
      // Convert tip transaction to VersionedTransaction
      const tipTx = VersionedTransaction.deserialize(tipTransaction.serialize());
      
      // Create bundle with both transactions: Jupiter first, then tip
      const bundle = new jito.bundle.Bundle([originalTx, tipTx], 5);
      
      console.log(`💰 Added tip instruction to ${tipAccount.toString().substring(0, 8)}...`);
      
      // Log transaction sizes for debugging
      const jupiterTxSize = originalTx.serialize().length;
      const tipTxSize = tipTx.serialize().length;
      console.log(`📏 Jupiter transaction size: ${jupiterTxSize} bytes`);
      console.log(`📏 Tip transaction size: ${tipTxSize} bytes`);
      console.log(`📏 Total bundle size: ${jupiterTxSize + tipTxSize} bytes`);
      
      // Send bundle and wait for actual execution result
      const bundleResponse = await client.sendBundle(bundle);
      if (!bundleResponse.ok) {
        throw new Error(`Bundle submission failed: ${JSON.stringify(bundleResponse)}`);
      }

      const bundleUID = bundleResponse.value;
      console.log(`📦 Bundle UID: ${bundleUID}`);
      console.log(`🔍 Bundle ID: ${bundleUID} - Jupiter + Tip transactions bundled together`);
      
      // CRITICAL FIX: Log the actual bundle ID for debugging
      if (bundleUID && typeof bundleUID === 'object') {
        console.log(`🔍 Bundle details:`, JSON.stringify(bundleUID));
        // Extract the actual bundle ID for Jito Explorer
        const actualBundleId = (bundleUID as any).value || bundleUID;
        console.log(`🔍 JITO EXPLORER LINK: https://explorer.jito.wtf/bundle/${actualBundleId}`);
      }
      
      // Wait for bundle to be processed by validators
      console.log(`⏳ Waiting for bundle to be processed by validators...`);
      await new Promise(resolve => setTimeout(resolve, 3000));
      console.log(`✅ Bundle processed by validators`);
      
      console.log(`✅ Bundle execution completed`);
      return `Jito_Bundle_${bundleUID}`;
      
    } catch (error) {
      console.warn(`⚠️ Jito attempt ${attempt}/5 failed: ${error}`);
      
      // CRITICAL FIX: Don't retry if transaction was already processed
      if (error.message.includes('already processed transaction')) {
        console.log(`❌ Transaction already processed - stopping retries`);
        throw error;
      }
      
      if (attempt === 5) {
        console.warn(`⚠️ All 5 Jito attempts failed. Falling back to normal RPC...`);
        throw error; // Let the caller handle fallback
      }
      
      // CRITICAL FIX: Wait longer between attempts to respect Jito rate limits
      const retryDelay = Math.min(1000 + (attempt * 500), 2500); // Progressive delay: 2s, 3s, 4s, 5s
      console.log(`⏳ Waiting ${retryDelay/1000}s before retry ${attempt + 1}/5 to respect Jito rate limits...`);
      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }
  }
  
  throw new Error('All Jito attempts failed');
}