import { ethers, JsonRpcProvider, TransactionReceipt, Contract } from 'ethers';
import dotenv from 'dotenv';
dotenv.config();

/** ERC20 ABI for token operations */
const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function mint(address to, uint256 amount)',
  'function burn(uint256 amount)',
  'function burnFrom(address account, uint256 amount)',
];

/** Transaction result */
export interface TxResult {
  hash: string;
  block: number | null;
}

/** Unsigned transaction */
export interface UnsignedTx {
  to: string;
  value: string;
  nonce: number;
  gasLimit: string;
  maxFeePerGas: string | undefined;
  maxPriorityFeePerGas: string | undefined;
  chainId: number;
  data: string;
}

/** Token info */
export interface TokenInfo {
  address: string;
  symbol: string;
  decimals: number;
  balance: string;
}

/**
 * Selendra Transaction SDK - Simple API for blockchain transfers
 */
export class SelendraSDK {
  readonly rpcUrl: string;
  readonly chainId: number;
  readonly provider: JsonRpcProvider;

  constructor() {
    this.rpcUrl = process.env.SELENDRA_RPC_URL || 'https://rpc-testnet.selendra.org';
    this.chainId = parseInt(process.env.CHAIN_ID || '1961');
    this.provider = new ethers.JsonRpcProvider(this.rpcUrl);
  }

  /** Get balance of address */
  async balance(address: string): Promise<string> {
    const balance = await this.provider.getBalance(address);
    return ethers.formatEther(balance);
  }

  /** Estimate gas limit for transaction */
  async estimateGas(from: string, to: string, amount: string | number, data: string = '0x'): Promise<string> {
    const gasLimit = await this.provider.estimateGas({
      from,
      to,
      value: ethers.parseEther(amount.toString()),
      data,
    });
    return gasLimit.toString();
  }

  /** Create unsigned tx for external signing (MetaMask) */
  async createTx(from: string, to: string, amount: string | number, data: string = '0x'): Promise<UnsignedTx> {
    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.estimateGas(from, to, amount, data),
    ]);

    return {
      to,
      value: ethers.parseEther(amount.toString()).toString(),
      nonce,
      gasLimit,
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }

  /** Send signed transaction */
  async sendSigned(signedTx: string): Promise<TxResult> {
    const tx = await this.provider.broadcastTransaction(signedTx);
    const receipt = await tx.wait() as TransactionReceipt;
    return { hash: receipt.hash, block: receipt.blockNumber };
  }

  /** Verify signature */
  verify(message: string, signature: string): string {
    return ethers.verifyMessage(message, signature);
  }

  /** Get ERC20 token contract */
  getTokenContract(tokenAddress: string): Contract {
    return new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
  }

  /** Get ERC20 token info and balance */
  async tokenInfo(tokenAddress: string, walletAddress: string): Promise<TokenInfo> {
    const token = this.getTokenContract(tokenAddress);
    const [symbol, decimals, balance] = await Promise.all([
      token.symbol(),
      token.decimals(),
      token.balanceOf(walletAddress),
    ]);
    return {
      address: tokenAddress,
      symbol,
      decimals,
      balance: ethers.formatUnits(balance, decimals),
    };
  }

  /** Get ERC20 token balance */
  async tokenBalance(tokenAddress: string, walletAddress: string): Promise<string> {
    const token = this.getTokenContract(tokenAddress);
    const [decimals, balance] = await Promise.all([
      token.decimals(),
      token.balanceOf(walletAddress),
    ]);
    return ethers.formatUnits(balance, decimals);
  }

  /** Create unsigned ERC20 transfer tx */
  async createTokenTx(
    from: string,
    tokenAddress: string,
    to: string,
    amount: string | number
  ): Promise<UnsignedTx> {
    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    const data = token.interface.encodeFunctionData('transfer', [to, value]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: tokenAddress, data }),
    ]);

    return {
      to: tokenAddress,
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned ERC20 approve tx */
  async createApproveTx(
    from: string,
    tokenAddress: string,
    spender: string,
    amount: string | number
  ): Promise<UnsignedTx> {
    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    const data = token.interface.encodeFunctionData('approve', [spender, value]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: tokenAddress, data }),
    ]);

    return {
      to: tokenAddress,
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }

  /** Get token allowance */
  async tokenAllowance(tokenAddress: string, owner: string, spender: string): Promise<string> {
    const token = this.getTokenContract(tokenAddress);
    const [decimals, allowance] = await Promise.all([
      token.decimals(),
      token.allowance(owner, spender),
    ]);
    return ethers.formatUnits(allowance, decimals);
  }

  /** Create unsigned mint tx (requires minter role) */
  async createMintTx(
    from: string,
    tokenAddress: string,
    to: string,
    amount: string | number
  ): Promise<UnsignedTx> {
    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    const data = token.interface.encodeFunctionData('mint', [to, value]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: tokenAddress, data }),
    ]);

    return {
      to: tokenAddress,
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned burn tx (burns from caller's balance) */
  async createBurnTx(
    from: string,
    tokenAddress: string,
    amount: string | number
  ): Promise<UnsignedTx> {
    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    const data = token.interface.encodeFunctionData('burn', [value]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: tokenAddress, data }),
    ]);

    return {
      to: tokenAddress,
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned burnFrom tx (requires allowance) */
  async createBurnFromTx(
    from: string,
    tokenAddress: string,
    account: string,
    amount: string | number
  ): Promise<UnsignedTx> {
    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    const data = token.interface.encodeFunctionData('burnFrom', [account, value]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: tokenAddress, data }),
    ]);

    return {
      to: tokenAddress,
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      maxFeePerGas: feeData.maxFeePerGas?.toString(),
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas?.toString(),
      chainId: this.chainId,
      data,
    };
  }
}

// Export singleton and class
const sdk = new SelendraSDK();
export { sdk };
export default sdk;
