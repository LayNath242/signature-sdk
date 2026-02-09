import { ethers, Wallet, TypedDataDomain, TypedDataField } from 'ethers';

/**
 * Secure Signature Manager - EIP-712 typed data signing with security features
 * Prevents fake signatures through:
 * 1. EIP-712 structured data (domain separation)
 * 2. Deadline expiration
 * 3. Nonce tracking
 * 4. Chain ID binding
 * 5. Signature verification
 */

// ============== Types ==============

export interface SecureTransferRequest {
  from: string;
  to: string;
  token: string;          // Token address (or 0x0 for native)
  amount: string;         // Amount in wei
  nonce: number;          // Unique nonce
  deadline: number;       // Unix timestamp expiry
}

export interface SignedTransferRequest {
  request: SecureTransferRequest;
  signature: string;
  v: number;
  r: string;
  s: string;
}

export interface VerificationResult {
  valid: boolean;
  signer: string;
  error?: string;
}

// ============== EIP-712 Domain & Types ==============

const EIP712_DOMAIN_NAME = 'SelendraSDK';
const EIP712_DOMAIN_VERSION = '1';

const TRANSFER_TYPES: Record<string, TypedDataField[]> = {
  Transfer: [
    { name: 'from', type: 'address' },
    { name: 'to', type: 'address' },
    { name: 'token', type: 'address' },
    { name: 'amount', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
  ],
};

// ============== Secure Signature Manager ==============

export class SecureSignatureManager {
  private chainId: number;
  private usedNonces: Set<string> = new Set();

  constructor(chainId: number = 1961) {
    this.chainId = chainId;
  }

  /** Get EIP-712 domain */
  getDomain(): TypedDataDomain {
    return {
      name: EIP712_DOMAIN_NAME,
      version: EIP712_DOMAIN_VERSION,
      chainId: this.chainId,
    };
  }

  /** Generate unique nonce for address */
  generateNonce(address: string): number {
    const timestamp = Date.now();
    const random = Math.floor(Math.random() * 1000000);
    return parseInt(`${timestamp}${random}`.slice(-9));
  }

  /** Get deadline (default: 1 hour from now) */
  getDeadline(minutes: number = 60): number {
    return Math.floor(Date.now() / 1000) + minutes * 60;
  }

  /** Check if deadline has expired */
  isExpired(deadline: number): boolean {
    return Math.floor(Date.now() / 1000) > deadline;
  }

  /** Check if nonce was already used */
  isNonceUsed(from: string, nonce: number): boolean {
    const key = `${from.toLowerCase()}-${nonce}`;
    return this.usedNonces.has(key);
  }

  /** Mark nonce as used */
  markNonceUsed(from: string, nonce: number): void {
    const key = `${from.toLowerCase()}-${nonce}`;
    this.usedNonces.add(key);
  }

  /** Create a secure transfer request */
  createTransferRequest(
    from: string,
    to: string,
    token: string,
    amount: string,
    deadlineMinutes: number = 60
  ): SecureTransferRequest {
    return {
      from,
      to,
      token,
      amount,
      nonce: this.generateNonce(from),
      deadline: this.getDeadline(deadlineMinutes),
    };
  }

  /** Hash transfer request (EIP-712) */
  hashTransferRequest(request: SecureTransferRequest): string {
    return ethers.TypedDataEncoder.hash(
      this.getDomain(),
      TRANSFER_TYPES,
      request
    );
  }

  /** Sign transfer request with wallet (EIP-712) */
  async signTransferRequest(
    wallet: Wallet,
    request: SecureTransferRequest
  ): Promise<SignedTransferRequest> {
    // Validate request before signing
    if (wallet.address.toLowerCase() !== request.from.toLowerCase()) {
      throw new Error('Wallet address does not match request.from');
    }

    if (this.isExpired(request.deadline)) {
      throw new Error('Request deadline has already expired');
    }

    if (this.isNonceUsed(request.from, request.nonce)) {
      throw new Error('Nonce has already been used');
    }

    // Sign using EIP-712
    const signature = await wallet.signTypedData(
      this.getDomain(),
      TRANSFER_TYPES,
      request
    );

    // Split signature
    const sig = ethers.Signature.from(signature);

    return {
      request,
      signature,
      v: sig.v,
      r: sig.r,
      s: sig.s,
    };
  }

  /** Verify signature and recover signer */
  verifySignature(signedRequest: SignedTransferRequest): VerificationResult {
    const { request, signature } = signedRequest;

    try {
      // Check deadline
      if (this.isExpired(request.deadline)) {
        return {
          valid: false,
          signer: '',
          error: 'Signature has expired',
        };
      }

      // Check nonce
      if (this.isNonceUsed(request.from, request.nonce)) {
        return {
          valid: false,
          signer: '',
          error: 'Nonce has already been used',
        };
      }

      // Recover signer from EIP-712 signature
      const recoveredAddress = ethers.verifyTypedData(
        this.getDomain(),
        TRANSFER_TYPES,
        request,
        signature
      );

      // Verify signer matches from address
      const valid = recoveredAddress.toLowerCase() === request.from.toLowerCase();

      if (!valid) {
        return {
          valid: false,
          signer: recoveredAddress,
          error: `Signer mismatch: expected ${request.from}, got ${recoveredAddress}`,
        };
      }

      return {
        valid: true,
        signer: recoveredAddress,
      };
    } catch (error: any) {
      return {
        valid: false,
        signer: '',
        error: `Verification failed: ${error.message}`,
      };
    }
  }

  /** Execute signed request - verify before processing */
  async executeSignedRequest(
    signedRequest: SignedTransferRequest,
    executor: (request: SecureTransferRequest) => Promise<string>
  ): Promise<{ success: boolean; txHash?: string; error?: string }> {
    // Verify signature first
    const verification = this.verifySignature(signedRequest);

    if (!verification.valid) {
      return {
        success: false,
        error: verification.error,
      };
    }

    try {
      // Mark nonce as used BEFORE executing to prevent double-spend
      this.markNonceUsed(signedRequest.request.from, signedRequest.request.nonce);

      // Execute the transaction
      const txHash = await executor(signedRequest.request);

      return {
        success: true,
        txHash,
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /** Create message for MetaMask signing (eth_signTypedData_v4) */
  getMetaMaskSignRequest(request: SecureTransferRequest): {
    method: string;
    params: [string, string];
  } {
    const typedData = {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' },
          { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' },
        ],
        ...TRANSFER_TYPES,
      },
      primaryType: 'Transfer',
      domain: this.getDomain(),
      message: request,
    };

    return {
      method: 'eth_signTypedData_v4',
      params: [request.from, JSON.stringify(typedData)],
    };
  }
}

// Export singleton
export const secureSignature = new SecureSignatureManager(
  parseInt(process.env.CHAIN_ID || '1961')
);

export default secureSignature;
