"use client";

import { useState } from "react";
import type { CampaignMemberItem, OrganizerAccount } from "@/core/client";

interface CampaignMembersManagerProps {
  campaignId: string;
  initialMembers: CampaignMemberItem[];
  availableOrganizers: OrganizerAccount[];
}

export function CampaignMembersManager({
  campaignId,
  initialMembers,
  availableOrganizers,
}: CampaignMembersManagerProps) {
  const [members, setMembers] = useState<CampaignMemberItem[]>(initialMembers);
  const [selectedOrganizerId, setSelectedOrganizerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGrant() {
    if (!selectedOrganizerId) {
      setError("Selecione um organizador para liberar edição.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organizador/campanhas/${campaignId}/membros`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizerId: selectedOrganizerId }),
      });
      const payload = (await response.json().catch(() => null)) as {
        member?: CampaignMemberItem;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.member) {
        setError(payload?.error?.message ?? "Não foi possível liberar edição.");
        return;
      }

      const saved = payload.member;
      setMembers((prev) =>
        prev.some((m) => m.organizerId === saved.organizerId)
          ? prev.map((m) => (m.organizerId === saved.organizerId ? saved : m))
          : [...prev, saved],
      );
      setSelectedOrganizerId("");
    } catch {
      setError("Falha de conexão ao atualizar permissões da campanha.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(organizerId: string) {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/organizador/campanhas/${campaignId}/membros`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizerId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setError(payload?.error?.message ?? "Não foi possível revogar permissão.");
        return;
      }
      setMembers((prev) => prev.filter((m) => m.organizerId !== organizerId));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
      <h2 className="text-lg font-bold text-[#122620]">
        Editores autorizados nesta Campanha
      </h2>
      <p className="mt-1 text-sm text-[#4B5D56]">
        Visualizadores da organização conseguem acompanhar esta campanha, mas só podem
        editá-la, dar baixa em pagamentos e sortear se forem adicionados aqui.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800"
        >
          {error}
        </div>
      ) : null}

      {members.length === 0 ? (
        <p className="mt-4 text-xs text-[#4B5D56]">
          Nenhum editor específico atribuído (apenas Super-Admin e Masters da organização
          podem editar).
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#E2E8E2]">
          {members.map((member) => (
            <li
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div>
                <p className="text-sm font-semibold text-[#122620]">
                  {member.name}
                  <span className="ml-2 rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[11px] font-semibold text-[#0F5434]">
                    Editor da Campanha
                  </span>
                </p>
                <p className="text-xs text-[#4B5D56]">{member.email}</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRevoke(member.organizerId)}
                className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Revogar acesso
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <select
          value={selectedOrganizerId}
          onChange={(event) => setSelectedOrganizerId(event.target.value)}
          className="min-w-[220px] flex-1 rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2 text-sm text-[#122620]"
        >
          <option value="">Selecione um organizador...</option>
          {availableOrganizers.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} ({account.email})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={handleGrant}
          className="rounded-xl bg-[#146C43] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F5434] disabled:opacity-50"
        >
          Liberar edição
        </button>
      </div>
    </section>
  );
}
