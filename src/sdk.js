import { ethers } from 'ethers';
import dotenv from 'dotenv';
dotenv.config();

/**
 * Selendra Transaction SDK - Simple API for blockchain transfers
 */
class SelendraSDK {
  constructor() {
    this.rpcUrl = process.env.SELENDRA_RPC_URL || 'https://rpc-testnet.selendra.org';
    this.chainId = parseInt(process.env.CHAIN_ID) || 1953;
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
  }

  /** Get balance of address */
  async balance(address) {
    const balance = await this.provider.getBalance(address);
    return ethers.formatEther(balance);
  }

  /** Create unsigned tx for external signing (MetaMask) */
  async createTx(from, to, amount) {
    const [nonce, feeData] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
    ]);

    return {
      to,
      value: ethers.parseEther(amount.toString()).toString(),
      nonce,
      gasLimit: '21000',
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
    };
  }

  /** Send signed transaction */
  async sendSigned(signedTx) {
    const tx = await this.provider.broadcastTransaction(signedTx);
    const receipt = await tx.wait();
    return { hash: receipt.hash, block: receipt.blockNumber };
  }

  /** Verify signature */
  verify(message, signature) {
    return ethers.verifyMessage(message, signature);
  }
}

// Export singleton and class
const sdk = new SelendraSDK();
export { SelendraSDK };
export default sdk;
