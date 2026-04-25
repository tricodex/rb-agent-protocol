import type { RiskAssessment } from "@rb-agent-protocol/ontology";

export function assessLocally(input: { decodedFunction?: string; approvalAmount?: string }): RiskAssessment {
  const critical = ["transferOwnership", "upgradeTo", "selfdestruct"].includes(input.decodedFunction ?? "");
  const unlimited = input.approvalAmount === (2n ** 256n - 1n).toString();
  if (critical) {
    return {
      provider: "local",
      riskLevel: "critical",
      riskScore: 95,
      factors: ["critical_function"],
      decodedFunction: input.decodedFunction,
      reasoning: "Privileged calldata function detected."
    };
  }
  if (unlimited) {
    return {
      provider: "local",
      riskLevel: "high",
      riskScore: 75,
      factors: ["unlimited_approval"],
      decodedFunction: input.decodedFunction,
      reasoning: "Unlimited approval amount detected."
    };
  }
  return {
    provider: "local",
    riskLevel: "low",
    riskScore: 10,
    factors: [],
    decodedFunction: input.decodedFunction,
    reasoning: "No local high-risk patterns detected."
  };
}

