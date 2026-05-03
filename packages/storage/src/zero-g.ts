import { createReceiptIntegrity, type ExecutionReceipt, type StoragePointer } from "@rb-agent-protocol/core";
import { Indexer, MemData } from "@0gfoundation/0g-storage-ts-sdk";
import { ethers } from "ethers";

export type ZeroGReceiptPayload = {
  fileName: string;
  content: string;
  contentHash: string;
};

export type ZeroGUploadResult = StoragePointer & {
  txHash?: string;
  txSeq?: number;
  fileName: string;
  contentHash: string;
};

export function prepareZeroGReceiptPayload(receipt: ExecutionReceipt): ZeroGReceiptPayload {
  const integrity = receipt.integrity ?? createReceiptIntegrity(receipt);
  return {
    fileName: `${receipt.id}.json`,
    content: `${JSON.stringify({ ...receipt, integrity }, null, 2)}\n`,
    contentHash: integrity.contentHash
  };
}

export class ZeroGStorageAdapter {
  constructor(
    private readonly rpcUrl = firstEnv("ZERO_G_RPC_URL") ?? "https://evmrpc-testnet.0g.ai",
    private readonly indexerRpc = firstEnv("ZERO_G_INDEXER_RPC") ?? "https://indexer-storage-testnet-turbo.0g.ai",
    private readonly privateKey = firstEnv("ZERO_G_PRIVATE_KEY", "MASTER_WALLET_PRIVATE_KEY")
  ) {}

  isConfigured(): boolean {
    return Boolean(this.rpcUrl && this.indexerRpc && this.privateKey);
  }

  async getSignerStatus() {
    if (!this.privateKey) {
      return {
        configured: false,
        address: null,
        balance0g: null,
        message: "No ZERO_G_PRIVATE_KEY or MASTER_WALLET_PRIVATE_KEY is configured."
      };
    }
    const provider = new ethers.JsonRpcProvider(this.rpcUrl);
    const signer = new ethers.Wallet(this.privateKey, provider);
    const balance = await provider.getBalance(signer.address);
    return {
      configured: true,
      address: signer.address,
      balance0g: ethers.formatEther(balance),
      rpcUrl: this.rpcUrl,
      indexerRpc: this.indexerRpc
    };
  }

  async saveReceipt(receipt: ExecutionReceipt): Promise<ZeroGUploadResult> {
    const payload = prepareZeroGReceiptPayload(receipt);
    if (!this.privateKey) {
      return {
        provider: "0g",
        uri: `0g://not-configured/${payload.fileName}`,
        rootHash: payload.contentHash,
        fileName: payload.fileName,
        contentHash: payload.contentHash
      };
    }
    const provider = new ethers.JsonRpcProvider(this.rpcUrl);
    const signer = new ethers.Wallet(this.privateKey, provider);
    const indexer = new Indexer(this.indexerRpc);
    const data = new TextEncoder().encode(payload.content);
    const memData = new MemData(data);
    const [tree, treeErr] = await memData.merkleTree();
    if (treeErr !== null) {
      throw new Error(`0G Merkle tree error: ${treeErr.message}`);
    }
    // The SDK currently exposes CJS-flavored ethers types while this package is ESM.
    const [tx, uploadErr] = await indexer.upload(memData, this.rpcUrl, signer as any);
    if (uploadErr !== null) {
      throw new Error(`0G upload error: ${uploadErr.message}`);
    }
    const rootHash = "rootHash" in tx ? tx.rootHash : tx.rootHashes[0];
    const txHash = "txHash" in tx ? tx.txHash : tx.txHashes[0];
    const txSeq = "txSeq" in tx ? tx.txSeq : tx.txSeqs[0];

    return {
      provider: "0g",
      uri: `0g://storage/${rootHash}`,
      rootHash: rootHash ?? tree?.rootHash() ?? payload.contentHash,
      txHash,
      txSeq,
      fileName: payload.fileName,
      contentHash: payload.contentHash
    };
  }
}

function firstEnv(...names: string[]): string | undefined {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}
