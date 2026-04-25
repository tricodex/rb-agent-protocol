import type { ExecutionReceipt, StoragePointer } from "@rb-agent-protocol/core";

export class ZeroGStorageAdapter {
  async saveReceipt(receipt: ExecutionReceipt): Promise<StoragePointer> {
    if (!process.env.ZERO_G_PRIVATE_KEY) {
      return {
        provider: "0g",
        uri: `0g://not-configured/${receipt.id}`
      };
    }
    return {
      provider: "0g",
      uri: `0g://pending/${receipt.id}`,
      rootHash: undefined
    };
  }
}
