# Uniswap Integration Notes

## Useful

- The quote API is a strong fit for policy-gated agents because route, gas, simulation, and Permit2 data can be validated before any execution step.
- Requiring API calls from a backend keeps key handling straightforward for agent applications.

## Requested Improvements

- A compact "agent safety checklist" response section would help builders know which fields should be validated before signing.
- More examples showing Permit2 branches would reduce integration ambiguity.
- A stable minimal mock response fixture in the docs would make local testing easier.

## Current Integration

RB Agent Protocol uses the quote response as evidence for symbolic rules, including quote availability, simulation failure, estimated gas, route metadata, and Permit2 requirements.

