import { ethers, Wallet } from 'ethers';
import dotenv from 'dotenv';
import sdk, { UnsignedTx } from '../sdk.js';

dotenv.config();

const TOKEN_ADDRESS = '0x68edA522BAA70a55BeC5A9fd107bE4817CdE8eeF';
const RECIPIENT = '0x7f503F37FB7e60F84688Bb364e843beFBAff69b9';

async function signAndSend(wallet: Wallet, unsignedTx: UnsignedTx): Promise<string> {
  const feeData = await sdk.provider.getFeeData();
  const signedTx = await wallet.signTransaction({
    to: unsignedTx.to,
    value: BigInt(unsignedTx.value),
    nonce: unsignedTx.nonce,
    gasLimit: BigInt(unsignedTx.gasLimit),
    gasPrice: feeData.gasPrice || BigInt(unsignedTx.maxFeePerGas || '0'),
    chainId: unsignedTx.chainId,
    data: unsignedTx.data,
    type: 0,
  });
  const result = await sdk.sendSigned(signedTx);
  return result.hash;
}

async function main(): Promise<void> {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    console.error('PRIVATE_KEY not found in .env');
    process.exit(1);
  }

  const wallet = new ethers.Wallet(privateKey, sdk.provider);
  const fromAddress = wallet.address;

  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║          SELENDRA SDK - ERC20 FUNCTION TESTS             ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log('\nToken:', TOKEN_ADDRESS);
  console.log('Wallet:', fromAddress);
  console.log('Recipient:', RECIPIENT);

  // ========== 1. Token Info ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('1. tokenInfo() - Get token information');
  console.log('─────────────────────────────────────────────────────────────');
  const info = await sdk.tokenInfo(TOKEN_ADDRESS, fromAddress);
  console.log('   Symbol:', info.symbol);
  console.log('   Decimals:', info.decimals);
  console.log('   Balance:', info.balance);
  console.log('   ✅ PASS');

  // ========== 2. Token Balance ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('2. tokenBalance() - Get token balance');
  console.log('─────────────────────────────────────────────────────────────');
  const balance = await sdk.tokenBalance(TOKEN_ADDRESS, fromAddress);
  console.log('   Balance:', balance, info.symbol);
  console.log('   ✅ PASS');

  // ========== 3. Token Transfer ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('3. createTokenTx() - Transfer tokens');
  console.log('─────────────────────────────────────────────────────────────');
  const transferAmount = '5';
  console.log('   Transferring', transferAmount, info.symbol, 'to recipient...');
  const transferTx = await sdk.createTokenTx(fromAddress, TOKEN_ADDRESS, RECIPIENT, transferAmount);
  const transferHash = await signAndSend(wallet, transferTx);
  console.log('   Tx Hash:', transferHash);
  const balanceAfterTransfer = await sdk.tokenBalance(TOKEN_ADDRESS, fromAddress);
  console.log('   New Balance:', balanceAfterTransfer, info.symbol);
  console.log('   ✅ PASS');

  // ========== 4. Approve ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('4. createApproveTx() - Approve spender');
  console.log('─────────────────────────────────────────────────────────────');
  const approveAmount = '100';
  console.log('   Approving', approveAmount, info.symbol, 'for recipient...');
  const approveTx = await sdk.createApproveTx(fromAddress, TOKEN_ADDRESS, RECIPIENT, approveAmount);
  const approveHash = await signAndSend(wallet, approveTx);
  console.log('   Tx Hash:', approveHash);
  console.log('   ✅ PASS');

  // ========== 5. Check Allowance ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('5. tokenAllowance() - Check allowance');
  console.log('─────────────────────────────────────────────────────────────');
  const allowance = await sdk.tokenAllowance(TOKEN_ADDRESS, fromAddress, RECIPIENT);
  console.log('   Allowance:', allowance, info.symbol);
  console.log('   ✅ PASS');

  // ========== 6. Mint ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('6. createMintTx() - Mint new tokens');
  console.log('─────────────────────────────────────────────────────────────');
  const mintAmount = '1000';
  console.log('   Minting', mintAmount, info.symbol, 'to self...');
  const mintTx = await sdk.createMintTx(fromAddress, TOKEN_ADDRESS, fromAddress, mintAmount);
  const mintHash = await signAndSend(wallet, mintTx);
  console.log('   Tx Hash:', mintHash);
  const balanceAfterMint = await sdk.tokenBalance(TOKEN_ADDRESS, fromAddress);
  console.log('   New Balance:', balanceAfterMint, info.symbol);
  console.log('   ✅ PASS');

  // ========== 7. Burn ==========
  console.log('\n─────────────────────────────────────────────────────────────');
  console.log('7. createBurnTx() - Burn tokens');
  console.log('─────────────────────────────────────────────────────────────');
  const burnAmount = '50';
  console.log('   Burning', burnAmount, info.symbol, 'from balance...');
  const burnTx = await sdk.createBurnTx(fromAddress, TOKEN_ADDRESS, burnAmount);
  const burnHash = await signAndSend(wallet, burnTx);
  console.log('   Tx Hash:', burnHash);
  const balanceAfterBurn = await sdk.tokenBalance(TOKEN_ADDRESS, fromAddress);
  console.log('   New Balance:', balanceAfterBurn, info.symbol);
  console.log('   ✅ PASS');

  // ========== Summary ==========
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║                    TEST SUMMARY                          ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  1. tokenInfo()       ✅ PASS                            ║');
  console.log('║  2. tokenBalance()    ✅ PASS                            ║');
  console.log('║  3. createTokenTx()   ✅ PASS                            ║');
  console.log('║  4. createApproveTx() ✅ PASS                            ║');
  console.log('║  5. tokenAllowance()  ✅ PASS                            ║');
  console.log('║  6. createMintTx()    ✅ PASS                            ║');
  console.log('║  7. createBurnTx()    ✅ PASS                            ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log('║  All 7 ERC20 functions tested successfully!              ║');
  console.log('╚══════════════════════════════════════════════════════════╝');

  console.log('\nFinal Balance:', balanceAfterBurn, info.symbol);
}

main().catch((error) => {
  console.error('❌ Test Failed:', error.message);
  process.exit(1);
});
