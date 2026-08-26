import { CheckCircle2, Clock3, FileText, TriangleAlert } from "lucide-react";
import type { AssessmentItem } from "@/lib/types";

export function SummaryBar({ items }: { items: AssessmentItem[] }) {
  const correct = items.filter((item) => (item.status === "CORRECT" || item.status === "MANUAL_ADJUSTED") && item.cfopStatus === "CORRETO").length;
  const divergent = items.filter((item) => item.status === "DIVERGENT" || item.status === "INVALID_NCM" || item.cfopStatus === "DIVERGENTE").length;
  const review = items.filter((item) => item.status === "REVIEW" || item.cfopStatus === "ALERTA" || item.cfopStatus === "CONTEXTO_PENDENTE").length;
  const metrics = [
    { icon: FileText, value: items.length, label: "itens", tone: "neutral" },
    { icon: CheckCircle2, value: correct, label: "corretos", tone: "success" },
    { icon: TriangleAlert, value: divergent, label: "divergentes", tone: "danger" },
    { icon: Clock3, value: review, label: review === 1 ? "requer revisão" : "requerem revisão", tone: "warning" },
  ];

  return (
    <section className="summary-bar" aria-label="Resumo da apuração">
      {metrics.map(({ icon: Icon, value, label, tone }) => (
        <div className={`summary-metric ${tone}`} key={label}>
          <Icon size={30} strokeWidth={1.8} />
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </section>
  );
}
