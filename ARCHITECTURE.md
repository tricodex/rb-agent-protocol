# Architecture

RB Agent Protocol is organized around a strict proposal-gate-execute lifecycle.

## Layers

1. Neural planning: converts user text into a typed `AgentPlan`.
2. Symbolic validation: evaluates the plan and later quote data against explicit policy.
3. Execution adapters: simulate, prepare a manual signature flow, or delegate approved work to an execution backend.
4. Receipt storage: writes the resulting trace for audit and replay.

## Data Contracts

The ontology package owns shared types for plans, quotes, risk assessments, facts, and rule results. The core package owns validation context, reports, receipts, and rule execution.

## Rule Behavior

Rules return `pass`, `fail`, `warn`, or `not_applicable`. A blocking failure prevents execution. Warnings preserve audit visibility when data is unavailable but not necessarily fatal in the selected mode.

## Adapter Strategy

External systems sit behind narrow interfaces. This keeps the protocol useful in three environments:

- Fully local simulation.
- API-backed quote and manual signing.
- Delegated execution and monitoring through a trusted backend.

