# RB Agent Protocol

![](example.png)

RB Agent Protocol is a neurosymbolic execution framework for safe onchain agents: neural models understand goals, symbolic rules validate actions, and execution adapters perform transactions only when policy checks pass.

The framework separates intent understanding from execution authority. A model can propose a structured plan, but deterministic policy checks decide whether that plan can move forward.

## Architecture

```mermaid
flowchart LR
  Goal["User goal"] --> Planner["LLM planner"]
  Planner --> Plan["Structured plan"]
  Plan --> PreRules["Pre-quote rules"]
  PreRules --> Quote["Uniswap quote"]
  Quote --> PostRules["Post-quote rules"]
  PostRules --> Execute["Execution adapter"]
  Execute --> Receipt["Receipt storage"]
```

## What Is Included

- Typed action plan schema and fact model.
- Deterministic rule engine for policy gating.
- Ollama, Gemini, and deterministic local planner adapters.
- Uniswap quote adapter with mock-safe fallback when no API key is configured.
- Simulate, manual-sign, and KeeperHub execution adapter interfaces.
- Local receipt writing, integrity hashes, and a 0G Storage adapter for receipt uploads.
- React demo UI for goal, plan, rule verdicts, quote, execution, and receipt.
- A working example agent that consumes the framework as a package.

## Quick Start

```bash
pnpm install
pnpm dev
pnpm dev:web
```

API: `http://localhost:8787`

Web UI: `http://localhost:5173`

The deterministic `mock` planner and mock quote path work without secrets. Live providers use the variables in `.env.example`.

## Integrations

- Uniswap is used as the quote source for swap plans. Quote data becomes rule evidence before execution is allowed.
- KeeperHub is represented as an execution adapter and risk-assessment boundary. Local risk checks are used when remote credentials are not configured.
- 0G Storage can upload saved receipt JSON through the backend when a funded server-side signer and 0G RPC/indexer endpoints are configured. Local receipt writing remains the default development path.

Check local integration configuration:

```bash
curl http://localhost:8787/api/integrations/status
```

Upload an existing local receipt to 0G Storage:

```bash
curl -X POST http://localhost:8787/api/storage/0g/upload \
  -H 'Content-Type: application/json' \
  -d '{"receiptId":"rbp_example"}'
```

## Example Agent

Run the packaged safe-swap example:

```bash
pnpm --filter @rb-agent-protocol/examples safe-swap
```

The example agent runs three goals through the same framework pipeline used by the API:

- safe quote request,
- unsupported-token block,
- unlimited-approval block.

Each run writes a receipt under `data/example-receipts` with a SHA-256 integrity hash.

## Core Flow

1. User enters a natural-language goal.
2. Planner returns JSON matching the `AgentPlan` schema.
3. Pre-quote rules validate chain, action, protocol, slippage, trade size, and execution mode.
4. Uniswap quote is requested or mocked.
5. Post-quote rules validate quote availability, simulation failure, gas, Permit2, reserve, human approval, risk, transaction data, and critical functions.
6. Execution adapter simulates, requests manual signature, or delegates to KeeperHub.
7. Receipt is written with plan, facts, rule results, quote, execution status, integrity hash, and storage pointer.
8. A saved receipt can be uploaded to 0G Storage, returning a root hash and transaction metadata.

## Rule Examples

- `R003`: Chain must be allowed by policy.
- `R005`: Slippage must be under policy and user maximum.
- `R008`: Quote simulation must not fail.
- `R010`: Permit2 requirements must be satisfied before execution.
- `R011`: Unlimited token approvals are blocked unless explicitly allowed.
- `R013`: Human approval is required for value-moving execution.
- `R014`: Risk level must be acceptable.
- `R016`: Transaction data must be non-empty before broadcast.
- `R020`: Tokens must be supported by policy.

## Repository Layout

```text
apps/api      Backend API
apps/web      Demo UI
packages/core Protocol engine and receipts
packages/ontology Schemas, facts, rules, policies
packages/llm  Planner adapters
packages/uniswap Quote adapter
packages/keeperhub Execution and risk adapters
packages/storage Receipt storage adapters
packages/examples Working example agents
policies      Sample policy files
tokens        Token registry
fixtures      Golden goal examples
```
