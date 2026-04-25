import {
  AgentPlanSchema,
  compilePlanFacts,
  compileQuoteFacts,
  compileRiskFacts,
  isBlocking,
  type AgentPlan,
  type Fact,
  type Policy,
  type Quote,
  type RiskAssessment,
  type RuleResult
} from "@rb-agent-protocol/ontology";
import type { ValidationContext, ValidationReport } from "./types.js";

const riskRank = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3
} as const;

export function compileFacts(input: {
  plan: AgentPlan;
  quote?: Quote;
  riskAssessment?: RiskAssessment;
}): Fact[] {
  return [
    ...compilePlanFacts(input.plan, input.plan.id ?? "plan"),
    ...(input.quote ? compileQuoteFacts(input.quote, input.quote.quoteId ?? "quote") : []),
    ...(input.riskAssessment ? compileRiskFacts(input.riskAssessment, "risk") : [])
  ];
}

export function validatePreQuote(context: ValidationContext): ValidationReport {
  return summarize([
    validateStructuredPlan(context.plan),
    ...validatePlanPolicy(context.plan, context.policy),
    validateExecutionMode(context.executionMode, context.policy)
  ]);
}

export function validatePostQuote(context: ValidationContext): ValidationReport {
  return summarize([
    validateStructuredPlan(context.plan),
    ...validatePlanPolicy(context.plan, context.policy),
    validateExecutionMode(context.executionMode, context.policy),
    validateQuoteExists(context),
    ...(context.quote ? validateQuote(context) : []),
    ...(context.riskAssessment ? validateRisk(context.riskAssessment, context.policy) : []),
    validateHumanApproval(context),
    validateTransactionData(context),
    validateCriticalFunction(context),
    validateUnlimitedApproval(context),
    ...validateApprovalActions(context.plan, context.policy)
  ]);
}

function summarize(ruleResults: RuleResult[]): ValidationReport {
  if (ruleResults.some(isBlocking)) {
    return { status: "blocked", ruleResults };
  }
  if (ruleResults.some((result) => result.status === "warn")) {
    return { status: "warning", ruleResults };
  }
  return { status: "approved", ruleResults };
}

function result(ruleId: string, description: string, status: RuleResult["status"], severity: RuleResult["severity"], evidence: unknown): RuleResult {
  return { ruleId, description, status, severity, evidence };
}

function validateStructuredPlan(plan: AgentPlan): RuleResult {
  const parsed = AgentPlanSchema.safeParse(plan);
  return result(
    "R001",
    "Plan must conform to the AgentPlan schema",
    parsed.success ? "pass" : "fail",
    parsed.success ? "info" : "blocking",
    parsed.success ? { intent: plan.intent } : parsed.error.flatten()
  );
}

function validatePlanPolicy(plan: AgentPlan, policy: Policy): RuleResult[] {
  const rules: RuleResult[] = [];
  rules.push(
    result(
      "R003",
      "Chain must be allowed by policy",
      policy.allowedChainIds.includes(plan.chainId) ? "pass" : "fail",
      policy.allowedChainIds.includes(plan.chainId) ? "info" : "blocking",
      { chainId: plan.chainId, allowedChainIds: policy.allowedChainIds }
    )
  );

  for (const action of plan.actions) {
    const actionAllowed = policy.allowedActions.includes(action.type);
    rules.push(result("R002", "Action must be allowed by policy", actionAllowed ? "pass" : "fail", actionAllowed ? "info" : "blocking", { action: action.type }));

    if (action.type === "swap") {
      const protocolAllowed = policy.allowedProtocols.includes(action.protocolPreference);
      const slippageMax = plan.constraints.maxSlippageBps ?? policy.maxSlippageBps;
      const slippageAllowed = action.slippageToleranceBps <= Math.min(slippageMax, policy.maxSlippageBps);
      const tokenBlocked = [action.tokenIn.symbol, action.tokenOut.symbol, action.tokenIn.address, action.tokenOut.address].some((token) =>
        policy.blockedTokens.map((item) => item.toLowerCase()).includes(token.toLowerCase())
      );
      const tokensAllowed = [action.tokenIn.symbol, action.tokenOut.symbol].every((token) => isAllowedToken(token, policy));

      rules.push(result("R004", "Protocol must be allowed by policy", protocolAllowed ? "pass" : "fail", protocolAllowed ? "info" : "blocking", { protocol: action.protocolPreference }));
      rules.push(result("R005", "Slippage must be under policy and user maximum", slippageAllowed ? "pass" : "fail", slippageAllowed ? "info" : "blocking", { requestedBps: action.slippageToleranceBps, maxBps: Math.min(slippageMax, policy.maxSlippageBps) }));
      rules.push(result("R006", "Trade size must be under policy maximum", action.amountIn.usdEstimate === undefined ? "warn" : action.amountIn.usdEstimate <= policy.maxTradeUsd ? "pass" : "fail", action.amountIn.usdEstimate === undefined ? "warning" : action.amountIn.usdEstimate <= policy.maxTradeUsd ? "info" : "blocking", { usdEstimate: action.amountIn.usdEstimate ?? null, maxTradeUsd: policy.maxTradeUsd }));
      rules.push(result("R019", "Blocked tokens may not be used", tokenBlocked ? "fail" : "pass", tokenBlocked ? "blocking" : "info", { tokenIn: action.tokenIn.symbol, tokenOut: action.tokenOut.symbol }));
      rules.push(result("R020", "Tokens must be supported by policy", tokensAllowed ? "pass" : "fail", tokensAllowed ? "info" : "blocking", { tokenIn: action.tokenIn.symbol, tokenOut: action.tokenOut.symbol, allowedTokens: policy.allowedTokens ?? [] }));
    }

    if (action.type === "approve") {
      const tokenBlocked = policy.blockedTokens.map((item) => item.toLowerCase()).includes(action.token.symbol.toLowerCase())
        || policy.blockedTokens.map((item) => item.toLowerCase()).includes(action.token.address.toLowerCase());
      const tokenAllowed = isAllowedToken(action.token.symbol, policy);
      rules.push(result("R019", "Blocked tokens may not be used", tokenBlocked ? "fail" : "pass", tokenBlocked ? "blocking" : "info", { token: action.token.symbol }));
      rules.push(result("R020", "Tokens must be supported by policy", tokenAllowed ? "pass" : "fail", tokenAllowed ? "info" : "blocking", { token: action.token.symbol, allowedTokens: policy.allowedTokens ?? [] }));
    }
  }

  return rules;
}

function isAllowedToken(symbol: string, policy: Policy): boolean {
  if (!policy.allowedTokens || policy.allowedTokens.length === 0) {
    return true;
  }
  return policy.allowedTokens.map((item) => item.toLowerCase()).includes(symbol.toLowerCase());
}

function validateExecutionMode(mode: ValidationContext["executionMode"], policy: Policy): RuleResult {
  const allowed = policy.executionModes.includes(mode);
  return result("R018", "Execution mode must be allowed", allowed ? "pass" : "fail", allowed ? "info" : "blocking", { mode, allowedModes: policy.executionModes });
}

function validateQuoteExists(context: ValidationContext): RuleResult {
  const requiresQuote = context.plan.actions.some((action) => action.type === "swap");
  if (!requiresQuote) {
    return result("R007", "Quote must exist before execution", "not_applicable", "info", { quoteRequired: false });
  }
  return result("R007", "Quote must exist before execution", context.quote ? "pass" : "fail", context.quote ? "info" : "blocking", { quotePresent: Boolean(context.quote), quoteRequired: true });
}

function validateQuote(context: ValidationContext): RuleResult[] {
  const quote = context.quote;
  if (!quote) return [];
  const planGasMax = context.plan.constraints.maxGasUsd ?? context.policy.maxGasUsd;
  const maxGasUsd = Math.min(planGasMax, context.policy.maxGasUsd);
  const rules: RuleResult[] = [];
  rules.push(result("R008", "Quote simulation must not fail", quote.txFailureReason ? "fail" : "pass", quote.txFailureReason ? "blocking" : "info", { txFailureReason: quote.txFailureReason ?? null }));
  rules.push(result("R009", "Estimated gas must be under user and policy maximum", quote.estimatedGasUsd === undefined ? "warn" : quote.estimatedGasUsd <= maxGasUsd ? "pass" : "fail", quote.estimatedGasUsd === undefined ? "warning" : quote.estimatedGasUsd <= maxGasUsd ? "info" : "blocking", { estimatedGasUsd: quote.estimatedGasUsd ?? null, maxGasUsd }));
  rules.push(result("R010", "Permit2 requirements must be satisfied before execution", quote.permitData && !context.permitSignature ? "fail" : "pass", quote.permitData && !context.permitSignature ? "blocking" : "info", { permitRequired: Boolean(quote.permitData), hasPermitSignature: Boolean(context.permitSignature) }));

  if (quote.deadline) {
    const now = context.now ?? new Date();
    const deadline = new Date(quote.deadline);
    rules.push(result("R017", "Quote must not be expired", Number.isNaN(deadline.valueOf()) || now <= deadline ? "pass" : "fail", Number.isNaN(deadline.valueOf()) || now <= deadline ? "info" : "blocking", { now: now.toISOString(), deadline: quote.deadline }));
  } else {
    rules.push(result("R017", "Quote must not be expired", "warn", "warning", { deadline: null }));
  }

  const reserve = context.plan.constraints.minNativeBalanceAfterWei ?? context.policy.minNativeBalanceAfterWei;
  if (context.walletNativeBalanceAfterWei !== undefined) {
    rules.push(result("R012", "Wallet must keep minimum native reserve", BigInt(context.walletNativeBalanceAfterWei) >= BigInt(reserve) ? "pass" : "fail", BigInt(context.walletNativeBalanceAfterWei) >= BigInt(reserve) ? "info" : "blocking", { walletNativeBalanceAfterWei: context.walletNativeBalanceAfterWei, reserve }));
  } else {
    rules.push(result("R012", "Wallet must keep minimum native reserve", "warn", "warning", { reserve, walletNativeBalanceAfterWei: null }));
  }

  return rules;
}

function validateRisk(risk: RiskAssessment, policy: Policy): RuleResult[] {
  const acceptable = riskRank[risk.riskLevel] <= riskRank[policy.maxRiskLevel];
  return [
    result("R014", "Risk level must be acceptable", acceptable ? "pass" : "fail", acceptable ? "info" : "blocking", { riskLevel: risk.riskLevel, maxRiskLevel: policy.maxRiskLevel })
  ];
}

function validateHumanApproval(context: ValidationContext): RuleResult {
  if (context.executionMode === "simulate") {
    return result("R013", "Human approval is required for value-moving execution", "not_applicable", "info", { executionMode: context.executionMode });
  }
  const required = context.policy.requireHumanApprovalForExecution || context.plan.requiresHumanApproval;
  const approved = !required || Boolean(context.humanApproval);
  return result("R013", "Human approval is required for value-moving execution", approved ? "pass" : "fail", approved ? "info" : "blocking", { required, humanApproval: Boolean(context.humanApproval) });
}

function validateTransactionData(context: ValidationContext): RuleResult {
  if (!context.transaction) {
    return result("R016", "Transaction data must be non-empty before broadcast", "not_applicable", "info", { transactionPresent: false });
  }
  const data = context.transaction.data;
  const ok = Boolean(data && data !== "0x");
  return result("R016", "Transaction data must be non-empty before broadcast", ok ? "pass" : "fail", ok ? "info" : "blocking", { dataPresent: ok });
}

function validateCriticalFunction(context: ValidationContext): RuleResult {
  const decoded = context.transaction?.decodedFunction ?? context.riskAssessment?.decodedFunction;
  if (!decoded) {
    return result("R015", "Critical calldata functions are blocked", "not_applicable", "info", { decodedFunction: null });
  }
  const blocked = ["transferOwnership", "upgradeTo", "selfdestruct"].includes(decoded);
  return result("R015", "Critical calldata functions are blocked", blocked ? "fail" : "pass", blocked ? "blocking" : "info", { decodedFunction: decoded });
}

function validateUnlimitedApproval(context: ValidationContext): RuleResult {
  const approvalActionAmount = context.plan.actions.find((action) => action.type === "approve")?.amount.raw;
  const approvalAmount = context.transaction?.approvalAmount ?? approvalActionAmount;
  if (!approvalAmount) {
    return result("R011", "Unlimited approvals are blocked unless explicitly allowed", "not_applicable", "info", { approvalAmount: null });
  }
  const maxUint256 = (2n ** 256n - 1n).toString();
  const blocked = approvalAmount === maxUint256 && !context.policy.allowUnlimitedApprovals;
  return result("R011", "Unlimited approvals are blocked unless explicitly allowed", blocked ? "fail" : "pass", blocked ? "blocking" : "info", { approvalAmount, allowUnlimitedApprovals: context.policy.allowUnlimitedApprovals });
}

function validateApprovalActions(plan: AgentPlan, policy: Policy): RuleResult[] {
  return plan.actions
    .filter((action) => action.type === "approve")
    .map((action) => result(
      "R021",
      "Approval actions require explicit bounded amounts",
      action.approvalKind === "unlimited" && !policy.allowUnlimitedApprovals ? "fail" : "pass",
      action.approvalKind === "unlimited" && !policy.allowUnlimitedApprovals ? "blocking" : "info",
      { approvalKind: action.approvalKind, token: action.token.symbol, spender: action.spender }
    ));
}
