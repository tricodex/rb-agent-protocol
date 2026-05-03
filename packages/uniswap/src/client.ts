import type { AgentPlan, Quote } from "@rb-agent-protocol/ontology";
import { buildQuoteInput, createMockQuote, normalizeQuote } from "./quote.js";

export class UniswapClient {
  constructor(
    private readonly apiKey = process.env.UNISWAP_API_KEY,
    private readonly baseUrl = process.env.UNISWAP_BASE_URL ?? "https://trade-api.gateway.uniswap.org/v1"
  ) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  async quote(plan: AgentPlan, swapper: string): Promise<Quote> {
    if (!this.apiKey) {
      return createMockQuote(plan);
    }
    const response = await fetch(`${this.baseUrl}/quote`, {
      method: "POST",
      headers: {
        "x-api-key": this.apiKey,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(buildQuoteInput(plan, swapper))
    });
    if (!response.ok) {
      throw new Error(`Uniswap quote failed: ${response.status} ${await response.text()}`);
    }
    return normalizeQuote(await response.json(), plan);
  }
}
