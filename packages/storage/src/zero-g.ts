import { createReceiptIntegrity, type ExecutionReceipt, type StoragePointer } from "@rb-agent-protocol/core";

export type ZeroGReceiptPayload = {
  fileName: string;
  content: string;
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
  async saveReceipt(receipt: ExecutionReceipt): Promise<StoragePointer> {
    const payload = prepareZeroGReceiptPayload(receipt);
    if (!process.env.ZERO_G_PRIVATE_KEY) {
      return {
        provider: "0g",
        uri: `0g://not-configured/${payload.fileName}`,
        rootHash: payload.contentHash
      };
    }
    return {
      provider: "0g",
      uri: `0g://pending/${payload.fileName}`,
      rootHash: payload.contentHash
    };
  }
}
