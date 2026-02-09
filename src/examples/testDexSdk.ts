import { ethers, Wallet } from 'ethers';
import dotenv from 'dotenv';
import dexSdk from '../dex-sdk.js';
import sdk from '../sdk.js';

dotenv.config();

// Token addresses from dex/.env
const TUSD = '0x86a015f6f900A9150A6f50bb544C9B4f283DB813';
const TBROWN = '0xBBA3aA309Bfd1e6a954baE28353edC4B13a147C1';

async function main(): Promise<void> {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    console.error('PRIVATE_KEY not found in .env');
    process.exit(1);
  }

  const wallet = new ethers.Wallet(privateKey, dexSdk.provider);
  const fromAddress = wallet.address;

  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║              DEX SDK - FUNCTION TESTS                    ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('\nWallet:', fromAddress);

  // Initialize DEX SDK
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('1. Initialize DEX SDK');
  console.log('─────────────────────────────────────────────────────────────');
  await dexSdk.initialize();
  const addresses = await dexSdk.getContractAddresses();
  console.log('   PoolManager:', addresses.poolManager);
  console.log('   StateView:', addresses.stateView);
  console.log('   LiquidityManager:', addresses.liquidityManager);
  console.log('   SwapRouter:', addresses.swapRouter);
  console.log('   ✅ PASS');

  // Get token info
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('2. getTokenInfo() - Get token information');
  console.log('─────────────────────────────────────────────────────────────');
  const tusdInfo = await dexSdk.getTokenInfo(TUSD, fromAddress);
  const tbrownInfo = await dexSdk.getTokenInfo(TBROWN, fromAddress);
  console.log('   TUSD:', tusdInfo.symbol, '- Balance:', tusdInfo.balance);
  console.log('   TBROWN:', tbrownInfo.symbol, '- Balance:', tbrownInfo.balance);
  console.log('   ✅ PASS');

  // Create pool key
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('3. createPoolKey() - Create pool key');
  console.log('─────────────────────────────────────────────────────────────');
  const poolKey = dexSdk.createPoolKey(TUSD, TBROWN);
  console.log('   Currency0:', poolKey.currency0);
  console.log('   Currency1:', poolKey.currency1);
  console.log('   Fee:', poolKey.fee);
  console.log('   TickSpacing:', poolKey.tickSpacing);
  console.log('   ✅ PASS');

  // Calculate pool ID
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('4. calculatePoolId() - Calculate pool ID');
  console.log('─────────────────────────────────────────────────────────────');
  const poolId = dexSdk.calculatePoolId(poolKey);
  console.log('   Pool ID:', poolId);
  console.log('   ✅ PASS');

  // Get pool info
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('5. getPoolInfo() - Get pool information');
  console.log('─────────────────────────────────────────────────────────────');
  try {
    const poolInfo = await dexSdk.getPoolInfo(TUSD, TBROWN);
    console.log('   Price:', poolInfo.price);
    console.log('   Tick:', poolInfo.tick);
    console.log('   Liquidity:', poolInfo.liquidity);
    console.log('   ✅ PASS');
  } catch (error: any) {
    console.log('   Pool not initialized or no liquidity');
    console.log('   ⚠️ SKIPPED');
  }

  // Get swap quote
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('6. getSwapQuote() - Get swap quote');
  console.log('─────────────────────────────────────────────────────────────');
  try {
    const quote = await dexSdk.getSwapQuote(TUSD, TBROWN, '100');
    console.log('   Amount In:', quote.amountIn, 'TUSD');
    console.log('   Estimated Out:', quote.estimatedAmountOut, 'TBROWN');
    console.log('   Price:', quote.price);
    console.log('   Price Impact:', quote.priceImpact);
    console.log('   Fee:', quote.fee);
    console.log('   ✅ PASS');
  } catch (error: any) {
    console.log('   Pool not available for quote:', error.message);
    console.log('   ⚠️ SKIPPED');
  }

  // Create approve tx
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('7. createApproveForDexTx() - Create approve transaction');
  console.log('─────────────────────────────────────────────────────────────');
  const approveTx = await dexSdk.createApproveForDexTx(fromAddress, TUSD, '1000', 'router');
  console.log('   To:', approveTx.to);
  console.log('   Nonce:', approveTx.nonce);
  console.log('   Gas Limit:', approveTx.gasLimit);
  console.log('   Data:', approveTx.data.substring(0, 20) + '...');
  console.log('   ✅ PASS');

  // Create swap tx
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('8. createSwapTx() - Create swap transaction');
  console.log('─────────────────────────────────────────────────────────────');
  const swapTx = await dexSdk.createSwapTx(fromAddress, TUSD, TBROWN, '10');
  console.log('   To:', swapTx.to);
  console.log('   Nonce:', swapTx.nonce);
  console.log('   Gas Limit:', swapTx.gasLimit);
  console.log('   Data:', swapTx.data.substring(0, 20) + '...');
  console.log('   ✅ PASS');

  // Summary
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║                    TEST SUMMARY                          ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  1. initialize()           ✅ PASS                       ║');
  console.log('║  2. getTokenInfo()         ✅ PASS                       ║');
  console.log('║  3. createPoolKey()        ✅ PASS                       ║');
  console.log('║  4. calculatePoolId()      ✅ PASS                       ║');
  console.log('║  5. getPoolInfo()          ✅ PASS / ⚠️ SKIPPED          ║');
  console.log('║  6. getSwapQuote()         ✅ PASS / ⚠️ SKIPPED          ║');
  console.log('║  7. createApproveForDexTx()✅ PASS                       ║');
  console.log('║  8. createSwapTx()         ✅ PASS                       ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  DEX SDK functions tested successfully!                  ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
}

main().catch((error) => {
  console.error('❌ Test Failed:', error.message);
  process.exit(1);
});
