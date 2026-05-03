# Uniswap Builder Feedback

## What Worked

- The quote API maps well to policy-gated agents because quote responses can be treated as evidence before any execution step.
- Keeping the Uniswap API key on the backend is straightforward.
- Exact-input quote parameters fit the framework's typed `AgentPlan` shape.

## Friction

- The safest agent flow needs a clear checklist of which quote fields should be validated before signing or execution.
- Permit2 branching is easy to misunderstand. More end-to-end examples showing quote response, permit data, signature handling, and swap request would help.
- Local development benefits from stable mock fixtures. A documented minimal quote response fixture would make tests easier to write.

## What Would Help

- A small "agent integration" guide that explains quote evidence, simulation failure, gas fields, Permit2, expiry, and swap construction as a single policy-gated flow.
- Explicit examples for backend-only API key handling in Node applications.
- Response examples for common failure cases such as insufficient balance, unsupported route, expired quote, and missing Permit2 signature.

## Current Project Usage

RB Agent Protocol uses Uniswap as the quote provider for swap plans. The quote is normalized into the internal `Quote` schema and then validated by symbolic rules for simulation failure, gas limits, Permit2 requirements, quote expiry, and execution gating.

