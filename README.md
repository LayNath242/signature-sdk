# Selendra SDK

Simple SDK for Selendra blockchain transactions.

## Install

```bash
npm install
```

## Setup

```env
SELENDRA_RPC_URL=https://rpc-testnet.selendra.org
PRIVATE_KEY=your_private_key
```

## Usage

```javascript
import sdk from './src/sdk.js';

// Connect wallet
sdk.connect();

// Check balance
const bal = await sdk.balance();

// Transfer
const tx = await sdk.transfer('0xRecipient', '0.1');
console.log('Hash:', tx.hash);

// Create unsigned tx (for MetaMask)
const unsignedTx = await sdk.createTx(from, to, amount);

// Sign message
const sig = await sdk.sign('Hello');

// Verify signature
const signer = sdk.verify('Hello', sig);
```

## API

| Method | Description |
|--------|-------------|
| `connect(privateKey?)` | Connect wallet |
| `balance(address?)` | Get balance in SEL |
| `transfer(to, amount)` | Send transfer |
| `createTx(from, to, amount)` | Create unsigned tx |
| `sendSigned(signedTx)` | Broadcast signed tx |
| `sign(message)` | Sign message |
| `verify(message, sig)` | Verify signature |

## License

MIT
