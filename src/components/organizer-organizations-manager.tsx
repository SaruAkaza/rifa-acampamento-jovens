"use client";

import Link from "next/link";
import { useState } from "react";
import {
  slugifyText,
  type OrganizationDetail,
  type OrganizationRole,
  type OrganizerAccount,
} from "@/core/client";

interface OrganizerOrganizationsManagerProps {
  initialOrganizations: OrganizationDetail[];
  availableOrganizers: OrganizerAccount[];
  currentOrganizer: OrganizerAccount;
}

export function OrganizerOrganizationsManager({
  initialOrganizations,
  availableOrganizers,
  currentOrganizer,
}: OrganizerOrganizationsManagerProps) {
  const [organizations, setOrganizations] =
    useState<OrganizationDetail[]>(initialOrganizations);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [primaryColor, setPrimaryColor] = useState("#146C43");
  const [planName, setPlanName] = useState("FREE");
  const [maxActiveCampaigns, setMaxActiveCampaigns] = useState("");
  const [masterOrganizerId, setMasterOrganizerId] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    slug: string;
    description: string;
    logoUrl: string;
    primaryColor: string;
    planName: string;
    maxActiveCampaigns: string;
  } | null>(null);
  const [savingBrand, setSavingBrand] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [memberDrafts, setMemberDrafts] = useState<
    Record<string, { organizerId: string; role: OrganizationRole }>
  >({});
  const [busyOrgId, setBusyOrgId] = useState<string | null>(null);
  const [orgFeedback, setOrgFeedback] = useState<
    Record<string, { type: "error" | "success"; text: string }>
  >({});

  function handleNameChange(nextName: string) {
    setName(nextName);
    if (!slugTouched) {
      setSlug(slugifyText(nextName));
    }
  }

  async function handleCreateOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);
    setCreating(true);

    try {
      const response = await fetch("/api/organizador/organizacoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          description,
          logoUrl: logoUrl.trim() || null,
          primaryColor: primaryColor.trim() || null,
          planName: planName.trim() || "FREE",
          maxActiveCampaigns: maxActiveCampaigns.trim()
            ? Number.parseInt(maxActiveCampaigns, 10)
            : null,
          masterOrganizerId: masterOrganizerId || null,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        organization?: OrganizationDetail;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.organization) {
        setCreateError(
          payload?.error?.message ?? "Não foi possível criar a organização.",
        );
        return;
      }

      const created = payload.organization;
      setOrganizations((prev) => [...prev, created]);
      setName("");
      setSlug("");
      setSlugTouched(false);
      setDescription("");
      setLogoUrl("");
      setPrimaryColor("#146C43");
      setPlanName("FREE");
      setMaxActiveCampaigns("");
      setMasterOrganizerId("");
      setCreateSuccess(`Organização "${created.name}" criada com sucesso.`);
    } catch {
      setCreateError("Falha de conexão ao criar a organização.");
    } finally {
      setCreating(false);
    }
  }

  async function handleAddMember(orgId: string) {
    const draft = memberDrafts[orgId];
    if (!draft?.organizerId) {
      setOrgFeedback((prev) => ({
        ...prev,
        [orgId]: { type: "error", text: "Selecione um organizador." },
      }));
      return;
    }

    setBusyOrgId(orgId);
    setOrgFeedback((prev) => {
      const copy = { ...prev };
      delete copy[orgId];
      return copy;
    });

    try {
      const response = await fetch(`/api/organizador/organizacoes/${orgId}/membros`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizerId: draft.organizerId,
          role: draft.role,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        member?: OrganizationDetail["members"][number];
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.member) {
        setOrgFeedback((prev) => ({
          ...prev,
          [orgId]: {
            type: "error",
            text: payload?.error?.message ?? "Não foi possível salvar o membro.",
          },
        }));
        return;
      }

      const saved = payload.member;
      setOrganizations((prev) =>
        prev.map((org) => {
          if (org.id !== orgId) return org;
          const exists = org.members.some((m) => m.organizerId === saved.organizerId);
          const nextMembers = exists
            ? org.members.map((m) =>
                m.organizerId === saved.organizerId ? saved : m,
              )
            : [...org.members, saved];
          return {
            ...org,
            members: nextMembers,
            membersCount: nextMembers.length,
          };
        }),
      );
      setOrgFeedback((prev) => ({
        ...prev,
        [orgId]: {
          type: "success",
          text: `Permissão de ${saved.name} atualizada.`,
        },
      }));
    } catch {
      setOrgFeedback((prev) => ({
        ...prev,
        [orgId]: { type: "error", text: "Falha de conexão ao atualizar membro." },
      }));
    } finally {
      setBusyOrgId(null);
    }
  }

  async function handleRemoveMember(orgId: string, organizerId: string) {
    setBusyOrgId(orgId);
    try {
      const response = await fetch(`/api/organizador/organizacoes/${orgId}/membros`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizerId }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setOrgFeedback((prev) => ({
          ...prev,
          [orgId]: {
            type: "error",
            text: payload?.error?.message ?? "Não foi possível remover o membro.",
          },
        }));
        return;
      }

      setOrganizations((prev) =>
        prev.map((org) => {
          if (org.id !== orgId) return org;
          const nextMembers = org.members.filter((m) => m.organizerId !== organizerId);
          return {
            ...org,
            members: nextMembers,
            membersCount: nextMembers.length,
          };
        }),
      );
    } finally {
      setBusyOrgId(null);
    }
  }

  function openEditBranding(org: OrganizationDetail) {
    setEditingOrgId(org.id);
    setEditDraft({
      name: org.name,
      slug: org.slug,
      description: org.description,
      logoUrl: org.logoUrl ?? "",
      primaryColor: org.primaryColor ?? "#146C43",
      planName: org.planName,
      maxActiveCampaigns:
        org.maxActiveCampaigns !== null ? String(org.maxActiveCampaigns) : "",
    });
  }

  async function handleSaveBranding(orgId: string) {
    if (!editDraft) return;
    setSavingBrand(true);
    setOrgFeedback((prev) => {
      const copy = { ...prev };
      delete copy[orgId];
      return copy;
    });

    try {
      const response = await fetch(`/api/organizador/organizacoes/${orgId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editDraft.name,
          slug: editDraft.slug,
          description: editDraft.description,
          logoUrl: editDraft.logoUrl.trim() || null,
          primaryColor: editDraft.primaryColor.trim() || null,
          ...(currentOrganizer.isSuperAdmin
            ? {
                planName: editDraft.planName.trim() || "FREE",
                maxActiveCampaigns: editDraft.maxActiveCampaigns.trim()
                  ? Number.parseInt(editDraft.maxActiveCampaigns, 10)
                  : null,
              }
            : {}),
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        organization?: OrganizationDetail;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.organization) {
        setOrgFeedback((prev) => ({
          ...prev,
          [orgId]: {
            type: "error",
            text: payload?.error?.message ?? "Não foi possível salvar a identidade visual.",
          },
        }));
        return;
      }

      const updated = payload.organization;
      setOrganizations((prev) =>
        prev.map((org) => (org.id === orgId ? updated : org)),
      );
      setEditingOrgId(null);
      setEditDraft(null);
      setOrgFeedback((prev) => ({
        ...prev,
        [orgId]: {
          type: "success",
          text: "Identidade visual atualizada com sucesso.",
        },
      }));
    } catch {
      setOrgFeedback((prev) => ({
        ...prev,
        [orgId]: { type: "error", text: "Falha de conexão ao salvar identidade." },
      }));
    } finally {
      setSavingBrand(false);
    }
  }

  async function handleLogoUpload(
    event: React.ChangeEvent<HTMLInputElement>,
    target: "create" | "edit",
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/organizador/uploads", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        url?: string;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.url) {
        if (target === "create") {
          setCreateError(payload?.error?.message ?? "Não foi possível enviar a logo.");
        } else if (editingOrgId) {
          setOrgFeedback((prev) => ({
            ...prev,
            [editingOrgId]: {
              type: "error",
              text: payload?.error?.message ?? "Não foi possível enviar a logo.",
            },
          }));
        }
        return;
      }

      if (target === "create") {
        setLogoUrl(payload.url);
      } else if (editDraft) {
        setEditDraft({ ...editDraft, logoUrl: payload.url });
      }
    } catch {
      if (target === "create") {
        setCreateError("Falha de conexão ao enviar a logo.");
      }
    } finally {
      setUploadingLogo(false);
    }
  }

  function canManageOrg(orgId: string): boolean {
    if (currentOrganizer.isSuperAdmin) return true;
    return currentOrganizer.organizations.some(
      (m) => m.organizationId === orgId && m.role === "ORG_MASTER",
    );
  }

  return (
    <div className="space-y-8">
      {currentOrganizer.isSuperAdmin ? (
        <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-[#122620]">
            Nova Organização (Guarda-chuva)
          </h2>
          <p className="mt-1 text-sm text-[#4B5D56]">
            Apenas o Super-Admin pode cadastrar novas igrejas, ministérios ou projetos
            parceiros na plataforma.
          </p>

          <form onSubmit={handleCreateOrganization} className="mt-5 grid gap-4 sm:grid-cols-2">
            {createError ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:col-span-2"
              >
                {createError}
              </div>
            ) : null}
            {createSuccess ? (
              <div
                role="status"
                className="rounded-xl border border-[#BBF7D0] bg-[#E8F5EC] px-4 py-3 text-sm text-[#166534] sm:col-span-2"
              >
                {createSuccess}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="org-name"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Nome da Organização
              </label>
              <input
                id="org-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(event) => handleNameChange(event.target.value)}
                placeholder="Ex.: Igreja Batista Central"
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              />
            </div>

            <div>
              <label
                htmlFor="org-slug"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Slug na vitrine (/org/slug)
              </label>
              <input
                id="org-slug"
                type="text"
                required
                value={slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(event.target.value.toLowerCase());
                }}
                placeholder="igreja-batista-central"
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="org-description"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Descrição pública (opcional)
              </label>
              <input
                id="org-description"
                type="text"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Breve descrição da causa, igreja ou projeto"
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              />
            </div>

            <div>
              <label
                htmlFor="org-logo"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Logo da Organização (opcional)
              </label>
              <div className="space-y-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={uploadingLogo}
                  onChange={(e) => handleLogoUpload(e, "create")}
                  className="block w-full text-xs text-[#4C6057] file:mr-3 file:rounded-lg file:border-0 file:bg-[#146C43] file:px-3 py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0F5434]"
                />
                <input
                  id="org-logo"
                  type="text"
                  value={logoUrl}
                  onChange={(event) => setLogoUrl(event.target.value)}
                  placeholder="Ou cole a URL da Logo (https://...)"
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="org-color"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Cor principal (White-Label)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="org-color"
                  type="color"
                  value={primaryColor}
                  onChange={(event) => setPrimaryColor(event.target.value)}
                  className="h-10 w-12 cursor-pointer rounded-lg border border-[#E2E8E2] bg-white p-1"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(event) => setPrimaryColor(event.target.value)}
                  placeholder="#146C43"
                  className="flex-1 rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm font-mono text-[#122620] outline-none focus:border-[#166534]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="org-plan"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Plano da Organização
              </label>
              <select
                id="org-plan"
                value={planName}
                onChange={(event) => setPlanName(event.target.value)}
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              >
                <option value="FREE">FREE</option>
                <option value="PRO">PRO</option>
                <option value="ENTERPRISE">ENTERPRISE</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="org-max-campaigns"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Limite de campanhas ativas (vazio = ilimitado)
              </label>
              <input
                id="org-max-campaigns"
                type="number"
                min={1}
                value={maxActiveCampaigns}
                onChange={(event) => setMaxActiveCampaigns(event.target.value)}
                placeholder="Ilimitado"
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              />
            </div>

            <div>
              <label
                htmlFor="org-master"
                className="mb-1.5 block text-sm font-medium text-[#122620]"
              >
                Organizador Master inicial (opcional)
              </label>
              <select
                id="org-master"
                value={masterOrganizerId}
                onChange={(event) => setMasterOrganizerId(event.target.value)}
                className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
              >
                <option value="">Nenhum (definir depois)</option>
                {availableOrganizers.map((orgAccount) => (
                  <option key={orgAccount.id} value={orgAccount.id}>
                    {orgAccount.name} ({orgAccount.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#146C43] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434] disabled:opacity-60"
              >
                {creating ? "Criando..." : "+ Criar Organização"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="space-y-5">
        {organizations.map((org) => {
          const canManage = canManageOrg(org.id);
          const draft = memberDrafts[org.id] ?? {
            organizerId: "",
            role: "ORG_VIEWER" as OrganizationRole,
          };
          const feedback = orgFeedback[org.id];

          return (
            <article
              key={org.id}
              className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8E2] pb-4">
                <div className="flex items-start gap-3">
                  {org.logoUrl ? (
                    <img
                      src={org.logoUrl}
                      alt={`Logo ${org.name}`}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#E2E8E2] bg-white object-cover"
                    />
                  ) : null}
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#122620]">{org.name}</h3>
                      {org.primaryColor ? (
                        <span
                          className="inline-block h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: org.primaryColor }}
                          title={`Cor principal: ${org.primaryColor}`}
                        />
                      ) : null}
                      <span className="rounded-full border border-[#DCE3DC] bg-[#F4F6F3] px-2.5 py-0.5 text-xs font-medium text-[#4C6057]">
                        {org.campaignsCount}{" "}
                        {org.campaignsCount === 1 ? "campanha" : "campanhas"}
                      </span>
                      <span className="rounded-full border border-[#146C43]/25 bg-[#E6F4EC] px-2.5 py-0.5 text-xs font-semibold text-[#0F5434]">
                        Plano {org.planName}
                        {org.maxActiveCampaigns !== null
                          ? ` (máx. ${org.maxActiveCampaigns} ativas)`
                          : " (ilimitado)"}
                      </span>
                    </div>
                    {org.description ? (
                      <p className="mt-1 text-sm text-[#4B5D56]">{org.description}</p>
                    ) : null}
                    <p className="mt-1 text-xs text-[#4B5D56]">
                      Link público:{" "}
                      <Link
                        href={`/org/${org.slug}`}
                        className="font-semibold text-[#146C43] underline"
                      >
                        /org/{org.slug}
                      </Link>
                    </p>
                  </div>
                </div>

                {canManage ? (
                  <button
                    type="button"
                    onClick={() =>
                      editingOrgId === org.id
                        ? setEditingOrgId(null)
                        : openEditBranding(org)
                    }
                    className="rounded-lg border border-[#DCE3DC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F231B] hover:bg-[#F4F6F3]"
                  >
                    {editingOrgId === org.id ? "Fechar edição" : "Identidade visual"}
                  </button>
                ) : null}
              </div>

              {editingOrgId === org.id && editDraft ? (
                <div className="mt-4 rounded-xl border border-[#146C43]/25 bg-[#F8F9F6] p-4 space-y-3">
                  <p className="text-xs font-bold text-[#122620]">
                    Personalizar marca da Organização (White-Label)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, name: e.target.value })
                      }
                      placeholder="Nome da organização"
                      className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                    />
                    <input
                      type="text"
                      value={editDraft.description}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, description: e.target.value })
                      }
                      placeholder="Descrição pública"
                      className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                    />
                    <div className="space-y-1.5">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingLogo}
                        onChange={(e) => handleLogoUpload(e, "edit")}
                        className="block w-full text-xs text-[#4C6057] file:mr-2.5 file:rounded-lg file:border-0 file:bg-[#146C43] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0F5434]"
                      />
                      <input
                        type="text"
                        value={editDraft.logoUrl}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, logoUrl: e.target.value })
                        }
                        placeholder="Ou cole a URL da Logo (https://...)"
                        className="w-full rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={editDraft.primaryColor}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, primaryColor: e.target.value })
                        }
                        className="h-9 w-10 cursor-pointer rounded border border-[#E2E8E2] bg-white p-0.5"
                      />
                      <input
                        type="text"
                        value={editDraft.primaryColor}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, primaryColor: e.target.value })
                        }
                        placeholder="#146C43"
                        className="flex-1 rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs font-mono text-[#122620]"
                      />
                    </div>
                    {currentOrganizer.isSuperAdmin ? (
                      <>
                        <select
                          value={editDraft.planName}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, planName: e.target.value })
                          }
                          className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                        >
                          <option value="FREE">Plano FREE</option>
                          <option value="PRO">Plano PRO</option>
                          <option value="ENTERPRISE">Plano ENTERPRISE</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={editDraft.maxActiveCampaigns}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              maxActiveCampaigns: e.target.value,
                            })
                          }
                          placeholder="Limite de campanhas ativas (vazio = ilimitado)"
                          className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                        />
                      </>
                    ) : null}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={savingBrand}
                      onClick={() => handleSaveBranding(org.id)}
                      className="rounded-lg bg-[#146C43] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0F5434] disabled:opacity-50"
                    >
                      {savingBrand ? "Salvando..." : "Salvar identidade"}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="mt-4">
                <h4 className="text-sm font-semibold text-[#122620]">
                  Membros da Organização ({org.members.length})
                </h4>
                <p className="text-xs text-[#4B5D56]">
                  <strong>Master</strong> cria/edita todas as campanhas e delega acessos.{" "}
                  <strong>Visualizador</strong> vê todas as campanhas da organização e só edita
                  aquelas em que receber permissão explícita.
                </p>

                {org.members.length === 0 ? (
                  <p className="mt-3 text-xs text-[#4B5D56]">
                    Nenhum membro vinculado ainda.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[#E2E8E2]">
                    {org.members.map((member) => (
                      <li
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div>
                          <p className="text-sm font-medium text-[#122620]">
                            {member.name}
                            <span
                              className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                member.role === "ORG_MASTER"
                                  ? "bg-[#E6F4EC] text-[#0F5434]"
                                  : "bg-[#EEF2F6] text-[#475569]"
                              }`}
                            >
                              {member.role === "ORG_MASTER" ? "Master" : "Visualizador"}
                            </span>
                          </p>
                          <p className="text-xs text-[#4B5D56]">{member.email}</p>
                        </div>
                        {canManage ? (
                          <button
                            type="button"
                            disabled={busyOrgId === org.id}
                            onClick={() => handleRemoveMember(org.id, member.organizerId)}
                            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Remover
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                {canManage ? (
                  <div className="mt-4 rounded-xl border border-[#E2E8E2] bg-[#F8F9F6] p-3.5">
                    <p className="mb-2 text-xs font-semibold text-[#122620]">
                      Vincular ou alterar papel de um organizador
                    </p>
                    {feedback ? (
                      <p
                        className={`mb-2 text-xs font-medium ${
                          feedback.type === "error" ? "text-red-700" : "text-[#146C43]"
                        }`}
                      >
                        {feedback.text}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={draft.organizerId}
                        onChange={(event) =>
                          setMemberDrafts((prev) => ({
                            ...prev,
                            [org.id]: { ...draft, organizerId: event.target.value },
                          }))
                        }
                        className="min-w-[200px] flex-1 rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                      >
                        <option value="">Selecione um organizador...</option>
                        {availableOrganizers.map((account) => (
                          <option key={account.id} value={account.id}>
                            {account.name} ({account.email})
                          </option>
                        ))}
                      </select>
                      <select
                        value={draft.role}
                        onChange={(event) =>
                          setMemberDrafts((prev) => ({
                            ...prev,
                            [org.id]: {
                              ...draft,
                              role: event.target.value as OrganizationRole,
                            },
                          }))
                        }
                        className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-2 text-xs text-[#122620]"
                      >
                        <option value="ORG_VIEWER">Visualizador (somente leitura)</option>
                        <option value="ORG_MASTER">Master da Organização</option>
                      </select>
                      <button
                        type="button"
                        disabled={busyOrgId === org.id}
                        onClick={() => handleAddMember(org.id)}
                        className="rounded-lg bg-[#146C43] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0F5434] disabled:opacity-50"
                      >
                        Salvar membro
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
