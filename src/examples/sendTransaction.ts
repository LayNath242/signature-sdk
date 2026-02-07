import { ethers, Wallet } from 'ethers';
import dotenv from 'dotenv';
import sdk, { UnsignedTx } from '../sdk.js';

dotenv.config();

/**
 * Example: Sign and send transaction using private key from .env
 * Private key is kept separate - only used for signing
 */
async function main(): Promise<void> {
  const privateKey = process.env.PRIVATE_KEY;
  if (!privateKey) {
    console.error('PRIVATE_KEY not found in .env');
    process.exit(1);
  }

  // Create wallet from private key (for signing only)
  const wallet: Wallet = new ethers.Wallet(privateKey, sdk.provider);
  const fromAddress: string = wallet.address;
  const toAddress: string = '0x7f503F37FB7e60F84688Bb364e843beFBAff69b9';
  const amount: string = '0.01';

  console.log('=== Transaction Details ===');
  console.log('From:', fromAddress);
  console.log('To:', toAddress);
  console.log('Amount:', amount, 'SEL');

  // Check balance
  const balance = await sdk.balance(fromAddress);
  console.log('Balance:', balance, 'SEL');

  // Create unsigned transaction
  const unsignedTx: UnsignedTx = await sdk.createTx(fromAddress, toAddress, amount);
  console.log('\n=== Unsigned Transaction ===');
  console.log(unsignedTx);

  // Sign the transaction with private key
  const signedTx = await wallet.signTransaction({
    to: unsignedTx.to,
    value: BigInt(unsignedTx.value),
    nonce: unsignedTx.nonce,
    gasLimit: BigInt(unsignedTx.gasLimit),
    maxFeePerGas: BigInt(unsignedTx.maxFeePerGas || '0'),
    maxPriorityFeePerGas: BigInt(unsignedTx.maxPriorityFeePerGas || '0'),
    chainId: unsignedTx.chainId,
    type: 2,
  });
  console.log('\n=== Signed Transaction ===');
  console.log(signedTx);

  // Send signed transaction
  console.log('\n=== Sending Transaction ===');
  const result = await sdk.sendSigned(signedTx);
  console.log('Transaction Hash:', result.hash);
  console.log('Block Number:', result.block);

  // Check new balance
  const newBalance = await sdk.balance(fromAddress);
  console.log('\nNew Balance:', newBalance, 'SEL');
}

main().catch(console.error);
