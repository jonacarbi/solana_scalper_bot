import { execSync } from 'child_process';

console.log('🔍 Debugging wallet cleanup...');

try {
  // Build the project first
  console.log('🔨 Building project...');
  execSync('npm run build', { stdio: 'inherit' });
  
  // Run a quick test to see what tokens are in the wallet
  console.log('🔍 Checking wallet contents...');
  execSync('node -e "import(\'./dist/executor.js\').then(m => m.getAllTokenAccounts(true)).then(tokens => { console.log(\'Wallet tokens:\', JSON.stringify(tokens, null, 2)); process.exit(0); }).catch(e => { console.error(e); process.exit(1); });"', { stdio: 'inherit' });
  
} catch (error) {
  console.error('❌ Debug failed:', error.message);
}
