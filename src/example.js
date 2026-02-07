import sdk from './sdk.js';

// Example usage of Selendra SDK

async function main() {
  const address = '0x2Be029eD2e54a661d36f9dBBD34AE4e744dE6E78';

  // Check balance
  const bal = await sdk.balance(address);
  console.log('Balance:', bal, 'SEL');

  // Create unsigned tx (for MetaMask signing)
  const tx = await sdk.createTx(address, '0x742d35Cc6634C0532925a3b844Bc9e7595f2bD58', '0.01');
  console.log('Unsigned Tx:', tx);
}

main().catch(console.error);
