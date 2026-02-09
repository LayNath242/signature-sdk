import { ethers, JsonRpcProvider, Contract, Wallet } from 'ethers';
import dotenv from 'dotenv';
dotenv.config();

// ============== Types ==============

export interface PoolKey {
  currency0: string;
  currency1: string;
  fee: number;
  tickSpacing: number;
  hooks: string;
}

export interface UnsignedTx {
  to: string;
  value: string;
  nonce: number;
  gasLimit: string;
  gasPrice: string;
  chainId: number;
  data: string;
}

export interface TxResult {
  hash: string;
  block: number | null;
}

export interface PoolInfo {
  poolKey: PoolKey;
  poolId: string;
  sqrtPriceX96: string;
  tick: string;
  liquidity: string;
  price: number;
}

export interface SwapQuote {
  tokenIn: string;
  tokenOut: string;
  amountIn: string;
  estimatedAmountOut: string;
  price: number;
  priceImpact: string;
  fee: string;
}

export interface TokenInfo {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  balance: string;
}

// ============== ABIs ==============

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function totalSupply() view returns (uint256)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
];

const POOL_MANAGER_ABI = [
  'function initialize((address,address,uint24,int24,address) key, uint160 sqrtPriceX96) returns (int24)',
];

const STATE_VIEW_ABI = [
  'function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)',
  'function getLiquidity(bytes32 poolId) view returns (uint128)',
  'function getPositionInfo(bytes32 poolId, address owner, int24 tickLower, int24 tickUpper, bytes32 salt) view returns (uint128 liquidity, uint256 feeGrowthInside0LastX128, uint256 feeGrowthInside1LastX128)',
];

const LIQUIDITY_MANAGER_ABI = [
  'function addLiquidity((address,address,uint24,int24,address) key, int24 tickLower, int24 tickUpper, int256 liquidityDelta) returns (int256, int256)',
  'function initializePool((address,address,uint24,int24,address) key, uint160 sqrtPriceX96) returns (int24)',
];

const SWAP_ROUTER_ABI = [
  'function swap((address,address,uint24,int24,address) key, (bool,int256,uint160) params) returns (int256)',
];

// ============== DEX SDK ==============

export class DexSDK {
  readonly provider: JsonRpcProvider;
  readonly chainId: number;
  
  private poolManager: Contract | null = null;
  private stateView: Contract | null = null;
  private liquidityManager: Contract | null = null;
  private swapRouter: Contract | null = null;

  // Constants
  private readonly SQRT_PRICE_1_1 = '79228162514264337593543950336';
  private readonly MIN_TICK = -887220;
  private readonly MAX_TICK = 887220;
  private readonly FEE_MEDIUM = 3000;
  private readonly TICK_SPACING_MEDIUM = 60;
  private readonly MIN_PRICE_LIMIT = '4295128740';
  private readonly MAX_PRICE_LIMIT = '1461446703485210103287273052203988822378723970341';

  private readonly FEE_TICK_SPACING: Record<number, number> = {
    100: 1,
    500: 10,
    3000: 60,
    10000: 200,
  };

  constructor() {
    const rpcUrl = process.env.SELENDRA_RPC_URL || 'https://rpc-testnet.selendra.org';
    this.chainId = parseInt(process.env.CHAIN_ID || '1961');
    this.provider = new ethers.JsonRpcProvider(rpcUrl);
  }

  /** Initialize DEX contracts */
  async initialize(): Promise<void> {
    const poolManagerAddr = process.env.SELENDRA_POOL_MANAGER_ADDRESS;
    const stateViewAddr = process.env.SELENDRA_STATE_VIEW_ADDRESS;
    const liquidityManagerAddr = process.env.SELENDRA_LIQUIDITY_MANAGER_ADDRESS;
    const swapRouterAddr = process.env.SELENDRA_SWAP_ROUTER_ADDRESS;

    if (!poolManagerAddr || !stateViewAddr || !liquidityManagerAddr || !swapRouterAddr) {
      throw new Error('Missing DEX contract addresses in .env');
    }

    this.poolManager = new ethers.Contract(poolManagerAddr, POOL_MANAGER_ABI, this.provider);
    this.stateView = new ethers.Contract(stateViewAddr, STATE_VIEW_ABI, this.provider);
    this.liquidityManager = new ethers.Contract(liquidityManagerAddr, LIQUIDITY_MANAGER_ABI, this.provider);
    this.swapRouter = new ethers.Contract(swapRouterAddr, SWAP_ROUTER_ABI, this.provider);
  }

  /** Get token contract */
  getTokenContract(tokenAddress: string): Contract {
    return new ethers.Contract(tokenAddress, ERC20_ABI, this.provider);
  }

  /** Sort tokens for pool key */
  sortTokens(token0: string, token1: string): [string, string] {
    return token0.toLowerCase() < token1.toLowerCase() ? [token0, token1] : [token1, token0];
  }

  /** Get tick spacing for fee tier */
  getTickSpacing(fee: number): number {
    return this.FEE_TICK_SPACING[fee] || this.TICK_SPACING_MEDIUM;
  }

  /** Create pool key */
  createPoolKey(token0: string, token1: string, fee: number = 3000): PoolKey {
    const [c0, c1] = this.sortTokens(token0, token1);
    return {
      currency0: c0,
      currency1: c1,
      fee,
      tickSpacing: this.getTickSpacing(fee),
      hooks: ethers.ZeroAddress,
    };
  }

  /** Calculate pool ID */
  calculatePoolId(poolKey: PoolKey): string {
    return ethers.keccak256(
      ethers.AbiCoder.defaultAbiCoder().encode(
        ['address', 'address', 'uint24', 'int24', 'address'],
        [poolKey.currency0, poolKey.currency1, poolKey.fee, poolKey.tickSpacing, poolKey.hooks]
      )
    );
  }

  /** Convert price to sqrtPriceX96 */
  priceToSqrtPriceX96(price: number): string {
    const Q96 = BigInt(2) ** BigInt(96);
    const sqrtPrice = Math.sqrt(price);
    const sqrtPriceScaled = BigInt(Math.floor(sqrtPrice * 1e18));
    return ((sqrtPriceScaled * Q96) / BigInt(1e18)).toString();
  }

  /** Get token info */
  async getTokenInfo(tokenAddress: string, walletAddress?: string): Promise<TokenInfo> {
    const token = this.getTokenContract(tokenAddress);
    const [name, symbol, decimals, balance] = await Promise.all([
      token.name(),
      token.symbol(),
      token.decimals(),
      walletAddress ? token.balanceOf(walletAddress) : BigInt(0),
    ]);
    return {
      address: tokenAddress,
      name,
      symbol,
      decimals: Number(decimals),
      balance: ethers.formatUnits(balance, decimals),
    };
  }

  /** Get pool info */
  async getPoolInfo(token0: string, token1: string, fee: number = 3000): Promise<PoolInfo> {
    if (!this.stateView) await this.initialize();

    const poolKey = this.createPoolKey(token0, token1, fee);
    const poolId = this.calculatePoolId(poolKey);

    const [slot0, liquidity] = await Promise.all([
      this.stateView!.getSlot0(poolId),
      this.stateView!.getLiquidity(poolId),
    ]);

    const sqrtPriceX96 = BigInt(slot0[0]);
    const Q96 = BigInt(2) ** BigInt(96);
    const priceX192 = sqrtPriceX96 * sqrtPriceX96;
    const price = Number(priceX192) / Number(Q96 * Q96);

    return {
      poolKey,
      poolId,
      sqrtPriceX96: slot0[0].toString(),
      tick: slot0[1].toString(),
      liquidity: ethers.formatEther(liquidity),
      price,
    };
  }

  /** Get swap quote */
  async getSwapQuote(tokenIn: string, tokenOut: string, amountIn: string | number): Promise<SwapQuote> {
    if (!this.stateView) await this.initialize();

    const poolKey = this.createPoolKey(tokenIn, tokenOut);
    const poolId = this.calculatePoolId(poolKey);

    const [slot0, liquidity] = await Promise.all([
      this.stateView!.getSlot0(poolId),
      this.stateView!.getLiquidity(poolId),
    ]);

    const sqrtPriceX96 = BigInt(slot0[0]);
    const Q96 = BigInt(2) ** BigInt(96);
    const priceX192 = sqrtPriceX96 * sqrtPriceX96;
    const price = Number(priceX192) / Number(Q96 * Q96);

    const zeroForOne = tokenIn.toLowerCase() === poolKey.currency0.toLowerCase();
    const amountInNum = parseFloat(amountIn.toString());

    let estimatedAmountOut = zeroForOne ? amountInNum * price : amountInNum / price;
    const feePercent = poolKey.fee / 1000000;
    estimatedAmountOut *= 1 - feePercent;

    const liquidityNum = Number(ethers.formatEther(liquidity));
    const priceImpact = (amountInNum / liquidityNum) * 100;

    return {
      tokenIn,
      tokenOut,
      amountIn: amountIn.toString(),
      estimatedAmountOut: estimatedAmountOut.toFixed(18),
      price: zeroForOne ? price : 1 / price,
      priceImpact: priceImpact.toFixed(4) + '%',
      fee: (feePercent * 100).toFixed(2) + '%',
    };
  }

  /** Create unsigned initialize pool tx */
  async createInitializePoolTx(from: string, token0: string, token1: string, priceRatio: number = 1): Promise<UnsignedTx> {
    if (!this.liquidityManager) await this.initialize();

    const poolKey = this.createPoolKey(token0, token1);
    const sqrtPriceX96 = priceRatio === 1 ? this.SQRT_PRICE_1_1 : this.priceToSqrtPriceX96(priceRatio);

    const data = this.liquidityManager!.interface.encodeFunctionData('initializePool', [
      [poolKey.currency0, poolKey.currency1, poolKey.fee, poolKey.tickSpacing, poolKey.hooks],
      sqrtPriceX96,
    ]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: await this.liquidityManager!.getAddress(), data }),
    ]);

    return {
      to: await this.liquidityManager!.getAddress(),
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      gasPrice: feeData.gasPrice?.toString() || '0',
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned approve tx for DEX */
  async createApproveForDexTx(from: string, tokenAddress: string, amount: string | number, spender: 'router' | 'liquidity'): Promise<UnsignedTx> {
    if (!this.swapRouter || !this.liquidityManager) await this.initialize();

    const token = this.getTokenContract(tokenAddress);
    const decimals = await token.decimals();
    const value = ethers.parseUnits(amount.toString(), decimals);
    
    const spenderAddress = spender === 'router' 
      ? await this.swapRouter!.getAddress()
      : await this.liquidityManager!.getAddress();

    const data = token.interface.encodeFunctionData('approve', [spenderAddress, value]);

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
      gasPrice: feeData.gasPrice?.toString() || '0',
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned swap tx */
  async createSwapTx(from: string, tokenIn: string, tokenOut: string, amountIn: string | number): Promise<UnsignedTx> {
    if (!this.swapRouter) await this.initialize();

    const poolKey = this.createPoolKey(tokenIn, tokenOut);
    const zeroForOne = tokenIn.toLowerCase() === poolKey.currency0.toLowerCase();

    const tokenContract = this.getTokenContract(tokenIn);
    const decimals = await tokenContract.decimals();
    const amount = ethers.parseUnits(amountIn.toString(), decimals);

    const swapParams = {
      zeroForOne,
      amountSpecified: -amount,
      sqrtPriceLimitX96: zeroForOne ? this.MIN_PRICE_LIMIT : this.MAX_PRICE_LIMIT,
    };

    const data = this.swapRouter!.interface.encodeFunctionData('swap', [
      [poolKey.currency0, poolKey.currency1, poolKey.fee, poolKey.tickSpacing, poolKey.hooks],
      [swapParams.zeroForOne, swapParams.amountSpecified, swapParams.sqrtPriceLimitX96],
    ]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: await this.swapRouter!.getAddress(), data }).catch(() => BigInt(300000)),
    ]);

    return {
      to: await this.swapRouter!.getAddress(),
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      gasPrice: feeData.gasPrice?.toString() || '0',
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned add liquidity tx */
  async createAddLiquidityTx(
    from: string,
    token0: string,
    token1: string,
    liquidityAmount: string | number,
    tickLower?: number,
    tickUpper?: number
  ): Promise<UnsignedTx> {
    if (!this.liquidityManager) await this.initialize();

    const poolKey = this.createPoolKey(token0, token1);
    const liquidityDelta = ethers.parseEther(liquidityAmount.toString());

    const data = this.liquidityManager!.interface.encodeFunctionData('addLiquidity', [
      [poolKey.currency0, poolKey.currency1, poolKey.fee, poolKey.tickSpacing, poolKey.hooks],
      tickLower ?? this.MIN_TICK,
      tickUpper ?? this.MAX_TICK,
      liquidityDelta,
    ]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: await this.liquidityManager!.getAddress(), data }).catch(() => BigInt(500000)),
    ]);

    return {
      to: await this.liquidityManager!.getAddress(),
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      gasPrice: feeData.gasPrice?.toString() || '0',
      chainId: this.chainId,
      data,
    };
  }

  /** Create unsigned remove liquidity tx */
  async createRemoveLiquidityTx(
    from: string,
    token0: string,
    token1: string,
    liquidityAmount: string | number,
    tickLower?: number,
    tickUpper?: number
  ): Promise<UnsignedTx> {
    if (!this.liquidityManager) await this.initialize();

    const poolKey = this.createPoolKey(token0, token1);
    const liquidityDelta = -ethers.parseEther(liquidityAmount.toString());

    const data = this.liquidityManager!.interface.encodeFunctionData('addLiquidity', [
      [poolKey.currency0, poolKey.currency1, poolKey.fee, poolKey.tickSpacing, poolKey.hooks],
      tickLower ?? this.MIN_TICK,
      tickUpper ?? this.MAX_TICK,
      liquidityDelta,
    ]);

    const [nonce, feeData, gasLimit] = await Promise.all([
      this.provider.getTransactionCount(from),
      this.provider.getFeeData(),
      this.provider.estimateGas({ from, to: await this.liquidityManager!.getAddress(), data }).catch(() => BigInt(500000)),
    ]);

    return {
      to: await this.liquidityManager!.getAddress(),
      value: '0',
      nonce,
      gasLimit: gasLimit.toString(),
      gasPrice: feeData.gasPrice?.toString() || '0',
      chainId: this.chainId,
      data,
    };
  }

  /** Send signed transaction */
  async sendSigned(signedTx: string): Promise<TxResult> {
    const tx = await this.provider.broadcastTransaction(signedTx);
    const receipt = await tx.wait();
    return { hash: receipt!.hash, block: receipt!.blockNumber };
  }

  /** Get contract addresses */
  async getContractAddresses(): Promise<Record<string, string>> {
    if (!this.poolManager) await this.initialize();
    return {
      poolManager: await this.poolManager!.getAddress(),
      stateView: await this.stateView!.getAddress(),
      liquidityManager: await this.liquidityManager!.getAddress(),
      swapRouter: await this.swapRouter!.getAddress(),
    };
  }
}

// Export singleton
const dexSdk = new DexSDK();
export { dexSdk };
export default dexSdk;
