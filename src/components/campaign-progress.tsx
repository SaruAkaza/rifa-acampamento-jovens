import type { CampaignCounters } from "@/core/client";

interface CampaignProgressProps {
  counters: CampaignCounters;
  progressLabel: string;
  compact?: boolean;
}

export function CampaignProgress({
  counters,
  progressLabel,
  compact = false,
}: CampaignProgressProps) {
  const occupiedCount = counters.reserved + counters.paid;
  const progressPercent =
    counters.total > 0 ? Math.round((occupiedCount / counters.total) * 100) : 0;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#4B5D56]">
        <span>{progressLabel}</span>
        <span className="tabular-nums">
          {occupiedCount} de {counters.total} ({progressPercent}%)
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F1F5F9]">
        <div
          className="h-full rounded-full bg-[#166534] transition-all"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <dl
        className={`mt-5 grid grid-cols-3 gap-3 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] text-center ${
          compact ? "p-3" : "p-3.5"
        }`}
      >
        <div>
          <dt className="text-xs font-medium text-[#4B5D56]">Disponível</dt>
          <dd
            className={`tabular-nums font-bold text-[#166534] ${
              compact ? "mt-0.5 text-base" : "mt-1 text-xl"
            }`}
          >
            {counters.available}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#4B5D56]">Reservado</dt>
          <dd
            className={`tabular-nums font-bold text-[#B45309] ${
              compact ? "mt-0.5 text-base" : "mt-1 text-xl"
            }`}
          >
            {counters.reserved}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-[#4B5D56]">Pago</dt>
          <dd
            className={`tabular-nums font-bold text-[#475569] ${
              compact ? "mt-0.5 text-base" : "mt-1 text-xl"
            }`}
          >
            {counters.paid}
          </dd>
        </div>
      </dl>
    </div>
  );
}
