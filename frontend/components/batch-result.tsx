import { CheckCircle2, Copy, OctagonX, RefreshCw } from "lucide-react";
import type { BatchImportResult } from "@/lib/types";

export function BatchResult({ result }: { result: BatchImportResult }) {
  return (
    <section className="batch-result" aria-label="Resultado do último lote">
      <div className="batch-summary">
        <strong>Último lote: {result.summary.received} arquivo(s)</strong>
        <span className="success"><CheckCircle2 size={16} />{result.summary.processedFiles} processados</span>
        <span className="success"><RefreshCw size={16} />{result.summary.enrichedFiles} enriquecidos</span>
        <span className="danger"><OctagonX size={16} />{result.summary.rejectedFiles} recusados</span>
        <span className="warning"><Copy size={16} />{result.summary.duplicateFiles} duplicados</span>
      </div>
      {result.rejected.length || result.duplicates.length || result.enriched.length ? (
        <div className="batch-details">
          {result.enriched.length ? <div className="batch-entry enriched"><strong>{result.summary.enrichedFiles} NF-e(s) enriquecida(s)</strong><span>Novos campos e análise CFOP recalculados sem duplicar produtos ou alterar decisões de NCM/PIS/COFINS.</span></div> : null}
          {result.rejected.map((entry) => (
            <div className="batch-entry rejected" key={`${entry.fileName}-${entry.code}`}>
              <strong>{entry.fileName}</strong><span>{entry.message}</span>
              <small>{entry.code}{entry.detectedCompetence ? ` · competência ${entry.detectedCompetence}` : ""}{entry.detectedCnpj ? ` · CNPJ ${entry.detectedCnpj}` : ""}</small>
            </div>
          ))}
          {result.duplicates.map((entry) => (
            <div className="batch-entry duplicate" key={`${entry.fileName}-${entry.nfeKey}`}>
              <strong>{entry.fileName}</strong><span>NF-e já importada para esta empresa.</span>
              <small>Chave {entry.nfeKey} · sessão {entry.existingCompetence}</small>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
