import { CheckCircle2, Clock3, RotateCcw, TriangleAlert, XCircle } from "lucide-react";
import type { ItemStatus } from "@/lib/types";

const statusMap = {
  CORRECT: { label: "Correto", className: "success", icon: CheckCircle2 },
  DIVERGENT: { label: "Divergente", className: "danger", icon: TriangleAlert },
  INVALID_NCM: { label: "NCM inválido", className: "danger", icon: XCircle },
  REVIEW: { label: "Requer revisão", className: "warning", icon: Clock3 },
  MANUAL_ADJUSTED: { label: "Ajustado", className: "success", icon: CheckCircle2 },
  REJECTED: { label: "Rejeitado", className: "muted", icon: RotateCcw },
} satisfies Record<ItemStatus, { label: string; className: string; icon: typeof CheckCircle2 }>;

export function StatusIndicator({ status, compact = false }: { status: ItemStatus; compact?: boolean }) {
  const current = statusMap[status];
  const Icon = current.icon;
  return (
    <span className={`status-indicator ${current.className}`} title={current.label}>
      <Icon size={compact ? 19 : 17} strokeWidth={2.2} />
      {compact ? null : <span>{current.label}</span>}
    </span>
  );
}

