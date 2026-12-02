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
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#4C6057]">
        <span>{progressLabel}</span>
        <span className="font-mono tabular-nums text-[#0F231B]">
          {occupiedCount} / {counters.total} ({progressPercent}%)
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF2ED]">
        <div
          className="h-full rounded-full bg-[#146C43] transition-all"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <dl
        className={`mt-4 grid grid-cols-3 divide-x divide-[#DCE3DC] rounded-xl border border-[#DCE3DC] bg-[#F4F6F3]/80 text-center ${
          compact ? "py-2.5" : "py-3"
        }`}
      >
        <div className="px-2">
          <dt className="text-xs font-medium text-[#4C6057]">Disponíveis</dt>
          <dd
            className={`font-mono tabular-nums font-bold text-[#146C43] ${
              compact ? "mt-0.5 text-base" : "mt-1 text-xl"
            }`}
          >
            {counters.available}
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-xs font-medium text-[#4C6057]">Reservados</dt>
          <dd
            className={`font-mono tabular-nums font-bold text-[#C26A0A] ${
              compact ? "mt-0.5 text-base" : "mt-1 text-xl"
            }`}
          >
            {counters.reserved}
          </dd>
        </div>
        <div className="px-2">
          <dt className="text-xs font-medium text-[#4C6057]">Pagos</dt>
          <dd
            className={`font-mono tabular-nums font-bold text-[#475569] ${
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
