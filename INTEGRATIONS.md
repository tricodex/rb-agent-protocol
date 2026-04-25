# Integration Approach

RB Agent Protocol uses external infrastructure as typed adapters behind the symbolic policy engine. The framework keeps the decision boundary explicit: models propose plans, rules decide whether a plan is allowed, and adapters execute or persist only after validation.

## Uniswap

The Uniswap adapter is the quote and route evidence provider for swap actions.

Current behavior:

- Builds exact-input quote requests from a validated `AgentPlan`.
- Sends `x-api-key` from backend configuration when `UNISWAP_API_KEY` is present.
- Falls back to a deterministic mock quote when no key is configured, so the framework and UI remain runnable locally.
- Normalizes route, amount, gas, Permit2, simulation failure, and deadline data into the shared `Quote` schema.
- Feeds quote evidence into post-quote rules such as gas limit, simulation failure, quote expiry, and Permit2 handling.

The important design point is that a quote is not treated as permission to execute. It is evidence consumed by the rule engine.

## KeeperHub

The KeeperHub package is the execution and risk adapter boundary.

Current behavior:

- Exposes the same `ExecutionAdapter` interface as simulate and manual-sign modes.
- Provides a `KeeperHubAdapter` with typed execution results and workflow identifiers.
- Includes local risk checks for unlimited approvals and critical calldata patterns while remote credentials are not configured.
- Feeds risk assessment evidence into the symbolic validator through `R014`, `R015`, and approval-related rules.

The intended production path is:

1. RB Agent Protocol validates the plan and quote.
2. KeeperHub decodes and risk-checks transaction calldata.
3. RB Agent Protocol blocks high-risk results or approved bounded execution.
4. KeeperHub executes and monitors the approved workflow.
5. RB Agent Protocol stores the final receipt and execution trace.

## 0G

The storage package prepares receipt payloads for decentralized persistence.

Current behavior:

- Writes local receipts during development.
- Computes a SHA-256 integrity hash over receipt content.
- Produces a 0G-ready payload with file name, JSON content, and content hash.
- Returns a `0g://` storage pointer shape with a root hash placeholder when credentials are not configured.

The intended production path is:

1. Policy, plan, facts, rule results, quote, risk assessment, execution result, and receipt integrity are bundled as JSON.
2. The storage adapter uploads the bundle to 0G Storage.
3. The returned root or transaction pointer is attached to the execution receipt.

## Example Agent

The example agent under `packages/examples` demonstrates how another builder can consume the framework without running the web app. It runs safe and unsafe goals through the same planner, rule, quote, risk, execution, and receipt pipeline used by the API.

Run it with:

```bash
pnpm --filter @rb-agent-protocol/examples safe-swap
```

## Contract Addresses

The current framework does not deploy custom contracts. It builds policy-gated execution flows around configured wallets and existing protocol contracts. Token addresses used by the default policy are listed in `tokens/mainnet.json`.

