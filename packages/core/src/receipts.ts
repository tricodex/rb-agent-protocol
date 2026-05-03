import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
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
    integrity: createReceiptIntegrity(receipt),
    storage: receipt.storage ?? {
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

export function createReceiptIntegrity(receipt: ExecutionReceipt): NonNullable<ExecutionReceipt["integrity"]> {
  return {
    algorithm: "sha256",
    contentHash: hashReceipt(receipt)
  };
}

export function verifyReceiptIntegrity(receipt: ExecutionReceipt): boolean {
  if (!receipt.integrity) {
    return false;
  }
  return receipt.integrity.contentHash === hashReceipt(receipt);
}

export function hashReceipt(receipt: ExecutionReceipt): string {
  return createHash("sha256").update(canonicalizeReceipt(receipt)).digest("hex");
}

function canonicalizeReceipt(receipt: ExecutionReceipt): string {
  const { integrity: _integrity, storage: _storage, ...unsignedReceipt } = receipt;
  return JSON.stringify(sortValue(unsignedReceipt));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortValue);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, sortValue(nested)])
    );
  }
  return value;
}
