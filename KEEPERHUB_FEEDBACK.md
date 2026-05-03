# KeeperHub Builder Feedback

## What Worked

- The execution-layer model is a strong fit for policy-gated agents. RB Agent Protocol can decide whether an action is allowed, then delegate approved execution to an adapter.
- The hosted MCP endpoint is the right direction because it avoids local process setup.
- The split between read-only actions and write actions is helpful for safe testing.

## Friction

- The fastest path for agent-framework integration would be a minimal typed TypeScript client or a compact REST example that creates, executes, and polls one workflow.
- It is easy to confuse `kh_` organization keys and `wfb_` user keys. The docs explain the difference, but the dashboard flow should make the correct key for MCP/API very obvious.
- For projects under time pressure, it would help to have a copy-paste "check auth and list workflows" example.

## What Would Help

- A smallest-possible workflow JSON fixture for a read-only wallet balance check.
- A risk-assessment-only endpoint or MCP tool example for transaction calldata.
- A guide specifically for agent frameworks: plan validation, risk check, submit workflow, poll status, store audit receipt.

## Current Project Usage

RB Agent Protocol includes a KeeperHub execution adapter boundary, local risk checks for unsafe approval and critical calldata patterns, and an API readiness check for KeeperHub organization keys. Remote workflow execution can be enabled by configuring a `kh_` organization API key.

