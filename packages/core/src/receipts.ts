import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ExecutionReceipt } from "./types.js";

export function createReceiptId(date = new Date()): string {
  const compact = date.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const random = Math.random().toString(36).slice(2, 8);
  return `rbp_${compact}_${random}`;
}

export async function writeLocalReceipt(receipt: ExecutionReceipt, directory = "data/receipts"): Promise<ExecutionReceipt> {
  const localPath = join(directory, `${receipt.id}.json`);
  await mkdir(dirname(localPath), { recursive: true });
  const stored: ExecutionReceipt = {
    ...receipt,
    storage: {
      provider: "local",
      uri: localPath
    }
  };
  await writeFile(localPath, `${JSON.stringify(stored, null, 2)}\n`, "utf8");
  return stored;
}

export async function readLocalReceipt(id: string, directory = "data/receipts"): Promise<ExecutionReceipt> {
  const raw = await readFile(join(directory, `${id}.json`), "utf8");
  return JSON.parse(raw) as ExecutionReceipt;
}
