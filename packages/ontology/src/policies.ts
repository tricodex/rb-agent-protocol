import { readFile } from "node:fs/promises";
import { PolicySchema, type Policy } from "./schemas.js";

export async function loadPolicy(path: string): Promise<Policy> {
  const raw = await readFile(path, "utf8");
  return PolicySchema.parse(JSON.parse(raw));
}
