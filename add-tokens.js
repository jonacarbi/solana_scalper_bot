#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Script to add tokens to token_code.txt file in plain text format
 * Usage: node add-tokens.js <tokens-file>
 * 
 * The tokens file should contain one token address per line
 */

function readExistingTokens(tokenCodePath) {
  if (!fs.existsSync(tokenCodePath)) {
    return [];
  }
  
  try {
    const content = fs.readFileSync(tokenCodePath, 'utf8');
    return content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#')); // Filter out empty lines and comments
  } catch (error) {
    console.warn('Warning: Could not read token_code.txt, starting with empty array');
    return [];
  }
}

function writeTokensFile(tokenCodePath, tokens) {
  try {
    const content = tokens.join('\n') + '\n';
    fs.writeFileSync(tokenCodePath, content);
    return true;
  } catch (error) {
    console.error('Error writing to token_code.txt:', error.message);
    return false;
  }
}

function readTokensFromFile(tokensFilePath) {
  if (!fs.existsSync(tokensFilePath)) {
    console.error(`Error: Tokens file '${tokensFilePath}' not found`);
    process.exit(1);
  }
  
  const content = fs.readFileSync(tokensFilePath, 'utf8');
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#')); // Filter out empty lines and comments
}



function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Usage: node add-tokens.js <tokens-file>');
    console.log('');
    console.log('The tokens file should contain one token address per line.');
    console.log('Example:');
    console.log('  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjkD1YQ9ivjCQRw');
    console.log('  9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');
    console.log('  HGnzgggPL2cUQXXJGBWJCXWNS5i7NqjGy6nMJKtbNbXP');
    process.exit(1);
  }
  
  const tokensFilePath = args[0];
  const tokenCodePath = path.join(process.cwd(), 'token_code.txt');
  
  console.log(`Reading tokens from: ${tokensFilePath}`);
  console.log(`Updating token_code.txt file: ${tokenCodePath}`);
  
  // Read existing tokens from token_code.txt
  const existingTokens = readExistingTokens(tokenCodePath);
  console.log(`Found ${existingTokens.length} existing tokens`);
  
  // Read new tokens from file
  const newTokens = readTokensFromFile(tokensFilePath);
  console.log(`Read ${newTokens.length} new tokens from file`);
  
  if (newTokens.length === 0) {
    console.log('No tokens found in the file. Nothing to add.');
    return;
  }
  
  // Merge tokens (avoid duplicates)
  const allTokens = [...new Set([...existingTokens, ...newTokens])];
  const addedCount = allTokens.length - existingTokens.length;
  
  console.log(`Adding ${addedCount} new tokens (${allTokens.length - addedCount} duplicates skipped)`);
  
  // Write to token_code.txt file
  const success = writeTokensFile(tokenCodePath, allTokens);
  
  if (success) {
    console.log(`✅ Successfully updated token_code.txt file!`);
    console.log(`Total tokens: ${allTokens.length}`);
  } else {
    console.log(`❌ Failed to update token_code.txt file!`);
    return;
  }
  
  if (addedCount > 0) {
    console.log('\nNewly added tokens:');
    newTokens.forEach((token, index) => {
      if (!existingTokens.includes(token)) {
        console.log(`  ${index + 1}. ${token}`);
      }
    });
  }
}

// Run main function if this file is executed directly
main();
