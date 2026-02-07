import { ethers, Wallet } from 'ethers';
import dotenv from 'dotenv';
import sdk, { UnsignedTx } from '../sdk.js';

dotenv.config();

/**
 * Example: ERC20 token transfer
 */
async function main(): Promise<void> {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    console.error('PRIVATE_KEY not found in .env');
    process.exit(1);
  }

  const wallet: Wallet = new ethers.Wallet(privateKey, sdk.provider);
  const fromAddress: string = wallet.address;
  const toAddress: string = '0x7f503F37FB7e60F84688Bb364e843beFBAff69b9';
  
  // SELToken on Selendra testnet (newly deployed)
  const tokenAddress: string = '0x68edA522BAA70a55BeC5A9fd107bE4817CdE8eeF';
  const amount: string = '10';

  console.log('=== Token Transfer ===');
  console.log('From:', fromAddress);
  console.log('To:', toAddress);
  console.log('Token:', tokenAddress);
  console.log('Amount:', amount);

  // Get token info
  const tokenInfo = await sdk.tokenInfo(tokenAddress, fromAddress);
  console.log('\n=== Token Info ===');
  console.log('Symbol:', tokenInfo.symbol);
  console.log('Decimals:', tokenInfo.decimals);
  console.log('Balance:', tokenInfo.balance);

  // Create unsigned token transfer
  const unsignedTx: UnsignedTx = await sdk.createTokenTx(fromAddress, tokenAddress, toAddress, amount);
  console.log('\n=== Unsigned Transaction ===');
  console.log(unsignedTx);

  // Sign the transaction (use legacy type for Selendra)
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
  console.log('\n=== Signed Transaction ===');
  console.log(signedTx);

  // Send signed transaction
  console.log('\n=== Sending Transaction ===');
  const result = await sdk.sendSigned(signedTx);
  console.log('Transaction Hash:', result.hash);
  console.log('Block Number:', result.block);

  // Check new balance
  const newBalance = await sdk.tokenBalance(tokenAddress, fromAddress);
  console.log('\nNew Token Balance:', newBalance);
}

main().catch(console.error);
