import { 
    Connection, 
    Keypair, 
    PublicKey, 
    SystemProgram, 
    Transaction, 
    VersionedTransaction 
  } from "@solana/web3.js";
  import * as fs from "fs";
  
  // ❌ This import is broken in your snippet
  // ✅ Should look something like this (verify the exact path in your jito-ts version)
  import * as jito from "jito-ts";
  import { BundleResult } from "jito-ts/dist/gen/block-engine/bundle";
  
  (async () => {
    const connection = new Connection("https://api.mainnet-beta.solana.com");
  
    // ⛔ The secret key line is cut off, I’ll mark it
    const keypair = Keypair.fromSecretKey(
      new Uint8Array(
        JSON.parse(
          fs.readFileSync("./keys/J1to9i14MbsQypE6C7KW7...") // MISSING CODE HERE
        )
      )
    );
  
    const importantTransaction = new Transaction();
    importantTransaction.add(
      SystemProgram.transfer({
        fromPubkey: keypair.publicKey,
        toPubkey: keypair.publicKey,
        lamports: 1,
      })
    );
  
    importantTransaction.feePayer = keypair.publicKey;
    importantTransaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  
    // Example raw tx send (commented out in your code)
    // const sx = await connection.sendRawTransaction(importantTransaction.serialize());
    // console.log(sx);
  
    // ⛔ The `searcherClient` import is unclear, fix depending on your jito-ts version
    const client = jito.searcher.searcherClient("frankfurt.mainnet.block-engine.jito.wtf");
  
    const tipAccount = new PublicKey((await client.getTipAccounts())[0]);
    const tip = 10_000;
  
    importantTransaction.add(
      SystemProgram.transfer({
        fromPubkey: keypair.publicKey,
        toPubkey: tipAccount,
        lamports: tip,
      })
    );
  
    importantTransaction.sign(keypair);
  
    const tx: VersionedTransaction = VersionedTransaction.deserialize(
      importantTransaction.serialize()
    );
  
    const bundle = new jito.bundle.Bundle([tx], 5);
  
    const onSuccess = (bundleResult: BundleResult) => {
      console.log("Bundle sent successfully! " + bundleResult.bundleId);
      if (bundleResult.accepted) {
        console.log("Bundle was accepted! " + bundleResult.accepted);
      }
      if (bundleResult.rejected) {
        console.log("Bundle was rejected! " + bundleResult.rejected);
        if (bundleResult.dropped) {
          console.log("Bundle was dropped! " + bundleResult.dropped);
        }
      }
    };
  
    const onError = (e: Error) => {
      console.log("Could not send bundle! " + e);
    };
  
    client.onBundleResult(onSuccess, onError);
  
    const bundleUID = await client.sendBundle(bundle);
    console.log(bundleUID);
  })();