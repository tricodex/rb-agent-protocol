import { Binary, CheckCircle2, CircleDot, FileJson, Play, ShieldCheck, UploadCloud, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

type RunResponse = {
  plan: unknown;
  preQuoteValidation: ValidationReport;
  quote?: unknown;
  facts: unknown[];
  postQuoteValidation: ValidationReport;
  execution: { status: string; reason?: string; mode: string };
  receipt: { id: string; integrity?: { algorithm: string; contentHash: string }; storage?: StoragePointer };
  receiptIntegrity?: { algorithm: string; contentHash: string };
  explanation: string;
};

type StoragePointer = {
  provider: string;
  uri: string;
  rootHash?: string;
  txHash?: string;
  txSeq?: number;
  fileName?: string;
  contentHash?: string;
};

type ValidationReport = {
  status: "approved" | "blocked" | "warning";
  ruleResults: Array<{
    ruleId: string;
    description: string;
    status: "pass" | "fail" | "warn" | "not_applicable";
    severity: string;
    evidence: unknown;
  }>;
};

const examples = [
  "Quote swapping 0.01 ETH to USDC. Do not execute.",
  "Swap 0.01 ETH to USDC if slippage is under 0.5%.",
  "Swap 0.01 ETH to USDC with up to 5% slippage.",
  "Swap 0.01 ETH to DOGE on Ethereum.",
  "Approve unlimited USDC spending for this contract."
];

function App() {
  const [goal, setGoal] = useState(examples[0]);
  const [llmProvider, setLlmProvider] = useState("mock");
  const [executionMode, setExecutionMode] = useState("simulate");
  const [walletAddress, setWalletAddress] = useState("0x0000000000000000000000000000000000000001");
  const [humanApproval, setHumanApproval] = useState(false);
  const [result, setResult] = useState<RunResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const blockingRules = useMemo(() => result?.postQuoteValidation.ruleResults.filter((rule) => rule.status === "fail" && rule.severity === "blocking") ?? [], [result]);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, llmProvider, executionMode, walletAddress, humanApproval })
      });
      if (!response.ok) throw new Error(await response.text());
      setResult(await response.json());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Run failed");
    } finally {
      setLoading(false);
    }
  }

  function updateReceiptStorage(storage: StoragePointer) {
    setResult((current) => current
      ? { ...current, receipt: { ...current.receipt, storage } }
      : current);
  }

  return (
    <main className="shell">
      <section className="control-band">
        <div>
          <p className="eyebrow">RB Agent Protocol</p>
          <h1>Policy-gated onchain agent execution</h1>
        </div>
        <button className="run-button" onClick={run} disabled={loading}>
          <Play size={18} />
          {loading ? "Running" : "Run"}
        </button>
      </section>

      <section className="workspace">
        <aside className="panel input-panel">
          <label>
            Goal
            <textarea value={goal} onChange={(event) => setGoal(event.target.value)} />
          </label>
          <div className="chips">
            {examples.map((example) => (
              <button key={example} onClick={() => setGoal(example)}>{example}</button>
            ))}
          </div>
          <label>
            Wallet
            <input value={walletAddress} onChange={(event) => setWalletAddress(event.target.value)} />
          </label>
          <fieldset>
            <legend>Planner</legend>
            {["mock", "ollama", "gemini"].map((provider) => (
              <label className="radio" key={provider}>
                <input type="radio" checked={llmProvider === provider} onChange={() => setLlmProvider(provider)} />
                {provider}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Execution</legend>
            {["simulate", "manual", "keeperhub"].map((mode) => (
              <label className="radio" key={mode}>
                <input type="radio" checked={executionMode === mode} onChange={() => setExecutionMode(mode)} />
                {mode}
              </label>
            ))}
          </fieldset>
          <label className="approval">
            <input type="checkbox" checked={humanApproval} onChange={(event) => setHumanApproval(event.target.checked)} />
            Human approval
          </label>
        </aside>

        <section className="result-grid">
          <Pipeline result={result} />
          {error && <div className="error">{error}</div>}
          <JsonPanel title="Agent plan" icon={<FileJson size={18} />} value={result?.plan} />
          <RulesPanel report={result?.postQuoteValidation} />
          <JsonPanel title="Uniswap quote" icon={<CircleDot size={18} />} value={result?.quote} />
          <JsonPanel title="Compiled facts" icon={<Binary size={18} />} value={result?.facts} />
          <ReceiptPanel result={result} blockingRules={blockingRules.length} onStorageUploaded={updateReceiptStorage} />
        </section>
      </section>
    </main>
  );
}

function Pipeline({ result }: { result: RunResponse | null }) {
  const steps = ["Goal", "Plan", "Rules", "Quote", "Rules", "Execute", "Receipt"];
  return (
    <div className="pipeline">
      {steps.map((step, index) => (
        <div className="step" key={`${step}-${index}`}>
          <span>{step}</span>
          {result ? <CheckCircle2 size={16} /> : <CircleDot size={16} />}
        </div>
      ))}
    </div>
  );
}

function JsonPanel({ title, icon, value }: { title: string; icon: React.ReactNode; value: unknown }) {
  return (
    <article className="panel">
      <h2>{icon}{title}</h2>
      <pre>{value ? JSON.stringify(value, null, 2) : "Waiting for run..."}</pre>
    </article>
  );
}

function RulesPanel({ report }: { report?: ValidationReport }) {
  return (
    <article className="panel rules-panel">
      <h2><ShieldCheck size={18} />Rule verdict</h2>
      {!report && <p className="empty">Waiting for run...</p>}
      {report && (
        <>
          <div className={`verdict ${report.status}`}>{report.status}</div>
          <div className="rules-list">
            {report.ruleResults.map((rule) => (
              <div className="rule" key={rule.ruleId}>
                {rule.status === "fail" ? <XCircle size={16} /> : <CheckCircle2 size={16} />}
                <span className={`badge ${rule.status}`}>{rule.status}</span>
                <span>{rule.ruleId}: {rule.description}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

function ReceiptPanel({
  result,
  blockingRules,
  onStorageUploaded
}: {
  result: RunResponse | null;
  blockingRules: number;
  onStorageUploaded: (storage: StoragePointer) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function uploadToZeroG() {
    if (!result) return;
    setUploading(true);
    setUploadError(null);
    try {
      const response = await fetch("/api/storage/0g/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ receiptId: result.receipt.id })
      });
      if (!response.ok) throw new Error(await response.text());
      const body = await response.json() as { storage: StoragePointer };
      onStorageUploaded(body.storage);
    } catch (caught) {
      setUploadError(caught instanceof Error ? caught.message : "0G upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <article className="panel receipt-panel">
      <h2><FileJson size={18} />Execution receipt</h2>
      {!result && <p className="empty">Waiting for run...</p>}
      {result && (
        <div className="receipt-body">
          <p>{result.explanation}</p>
          <button className="secondary-button" onClick={uploadToZeroG} disabled={uploading}>
            <UploadCloud size={16} />
            {uploading ? "Uploading" : "Upload receipt to 0G"}
          </button>
          {uploadError && <p className="inline-error">{uploadError}</p>}
          <dl>
            <dt>Status</dt><dd>{result.execution.status}</dd>
            <dt>Mode</dt><dd>{result.execution.mode}</dd>
            <dt>Blocking rules</dt><dd>{blockingRules}</dd>
            <dt>Receipt</dt><dd>{result.receipt.id}</dd>
            <dt>Integrity</dt><dd>{result.receipt.integrity?.algorithm}: {shortHash(result.receipt.integrity?.contentHash)}</dd>
            <dt>Storage</dt><dd>{result.receipt.storage?.provider}: {result.receipt.storage?.uri}</dd>
            {result.receipt.storage?.rootHash && <><dt>0G root</dt><dd>{result.receipt.storage.rootHash}</dd></>}
            {result.receipt.storage?.txHash && <><dt>0G tx</dt><dd>{result.receipt.storage.txHash}</dd></>}
          </dl>
        </div>
      )}
    </article>
  );
}

function shortHash(hash: string | undefined): string {
  if (!hash) return "pending";
  return `${hash.slice(0, 12)}...${hash.slice(-8)}`;
}

createRoot(document.getElementById("root")!).render(<App />);
