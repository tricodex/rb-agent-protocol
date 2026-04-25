import type { AgentPlan, Quote, RiskAssessment } from "./schemas.js";

export type Fact = {
  subject: string;
  predicate: string;
  object: string | number | boolean;
};

export function compilePlanFacts(plan: AgentPlan, subject = plan.id ?? "plan"): Fact[] {
  const facts: Fact[] = [
    { subject, predicate: "intent", object: plan.intent },
    { subject, predicate: "chain_id", object: plan.chainId },
    { subject, predicate: "execution_preference", object: plan.executionPreference },
    { subject, predicate: "requires_human_approval", object: plan.requiresHumanApproval }
  ];

  for (const [index, action] of plan.actions.entries()) {
    const actionSubject = `${subject}:action:${index}`;
    facts.push({ subject, predicate: "has_action", object: actionSubject });
    facts.push({ subject: actionSubject, predicate: "type", object: action.type });
    if (action.type === "swap") {
      facts.push({ subject: actionSubject, predicate: "token_in", object: action.tokenIn.symbol });
      facts.push({ subject: actionSubject, predicate: "token_out", object: action.tokenOut.symbol });
      facts.push({ subject: actionSubject, predicate: "amount_in_raw", object: action.amountIn.raw });
      facts.push({ subject: actionSubject, predicate: "max_slippage_bps", object: action.slippageToleranceBps });
      facts.push({ subject: actionSubject, predicate: "protocol", object: action.protocolPreference });
    }
    if (action.type === "approve") {
      facts.push({ subject: actionSubject, predicate: "token", object: action.token.symbol });
      facts.push({ subject: actionSubject, predicate: "spender", object: action.spender });
      facts.push({ subject: actionSubject, predicate: "approval_amount_raw", object: action.amount.raw });
      facts.push({ subject: actionSubject, predicate: "approval_kind", object: action.approvalKind });
    }
  }

  for (const [key, value] of Object.entries(plan.constraints)) {
    if (value !== undefined) {
      facts.push({ subject, predicate: key, object: value });
    }
  }

  return facts;
}

export function compileQuoteFacts(quote: Quote, subject = quote.quoteId ?? "quote"): Fact[] {
  const facts: Fact[] = [
    { subject, predicate: "provider", object: quote.provider },
    { subject, predicate: "token_in", object: quote.tokenIn.symbol },
    { subject, predicate: "token_out", object: quote.tokenOut.symbol },
    { subject, predicate: "amount_in", object: quote.amountIn },
    { subject, predicate: "simulation_failed", object: Boolean(quote.txFailureReason) },
    { subject, predicate: "permit_required", object: Boolean(quote.permitData) }
  ];

  if (quote.estimatedGasUsd !== undefined) {
    facts.push({ subject, predicate: "estimated_gas_usd", object: quote.estimatedGasUsd });
  }
  if (quote.slippageBps !== undefined) {
    facts.push({ subject, predicate: "slippage_bps", object: quote.slippageBps });
  }
  return facts;
}

export function compileRiskFacts(risk: RiskAssessment, subject = "risk"): Fact[] {
  return [
    { subject, predicate: "provider", object: risk.provider },
    { subject, predicate: "risk_level", object: risk.riskLevel },
    { subject, predicate: "risk_score", object: risk.riskScore },
    { subject, predicate: "decoded_function", object: risk.decodedFunction ?? "unknown" }
  ];
}
