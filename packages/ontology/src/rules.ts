export type RuleStatus = "pass" | "fail" | "warn" | "not_applicable";
export type RuleSeverity = "info" | "warning" | "blocking";

export type RuleResult = {
  ruleId: string;
  description: string;
  status: RuleStatus;
  severity: RuleSeverity;
  evidence: unknown;
};

export function isBlocking(result: RuleResult): boolean {
  return result.status === "fail" && result.severity === "blocking";
}

