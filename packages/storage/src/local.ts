import { readLocalReceipt, writeLocalReceipt, type ExecutionReceipt, type StoragePointer } from "@rb-agent-protocol/core";

export interface StorageAdapter {
  saveReceipt(receipt: ExecutionReceipt): Promise<StoragePointer>;
  loadReceipt(id: string): Promise<ExecutionReceipt>;
}

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private readonly directory = "data/receipts") {}

  async saveReceipt(receipt: ExecutionReceipt): Promise<StoragePointer> {
    const stored = await writeLocalReceipt(receipt, this.directory);
    return stored.storage ?? { provider: "local", uri: `${this.directory}/${receipt.id}.json` };
  }

  async loadReceipt(id: string): Promise<ExecutionReceipt> {
    return readLocalReceipt(id, this.directory);
  }
}

