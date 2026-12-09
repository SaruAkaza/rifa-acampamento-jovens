"use client";

import { useState } from "react";
import type {
  OrganizationDetail,
  OrganizationRole,
  OrganizerAccount,
} from "@/core/client";

interface OrganizerTeamManagerProps {
  initialOrganizers: OrganizerAccount[];
  currentOrganizerId: string;
  currentOrganizer?: OrganizerAccount;
  managedOrganizations?: OrganizationDetail[];
}

export function OrganizerTeamManager({
  initialOrganizers,
  currentOrganizerId,
  currentOrganizer,
  managedOrganizations = [],
}: OrganizerTeamManagerProps) {
  const [organizers, setOrganizers] = useState<OrganizerAccount[]>(initialOrganizers);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationId, setOrganizationId] = useState(
    managedOrganizations[0]?.id ?? "",
  );
  const [organizationRole, setOrganizationRole] =
    useState<OrganizationRole>("ORG_VIEWER");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canCreateOrganizer =
    !currentOrganizer ||
    currentOrganizer.isSuperAdmin ||
    managedOrganizations.length > 0;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrorMessage, setPwErrorMessage] = useState<string | null>(null);
  const [pwSuccessMessage, setPwSuccessMessage] = useState<string | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/organizador/equipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          organizationId: organizationId || null,
          organizationRole,
          isSuperAdmin: Boolean(currentOrganizer?.isSuperAdmin && isSuperAdmin),
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        organizer?: OrganizerAccount;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.organizer) {
        setErrorMessage(
          payload?.error?.message ?? "Não foi possível cadastrar o Organizador.",
        );
        return;
      }

      const created = payload.organizer;
      setOrganizers((prev) => [...prev, created]);
      setName("");
      setEmail("");
      setPassword("");
      setSuccessMessage(`Organizador "${created.name}" cadastrado com sucesso.`);
    } catch {
      setErrorMessage("Falha de conexão ao cadastrar o Organizador.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPwErrorMessage(null);
    setPwSuccessMessage(null);

    if (newPassword !== confirmPassword) {
      setPwErrorMessage("A confirmação da nova senha não confere.");
      return;
    }

    setPwSubmitting(true);
    try {
      const response = await fetch("/api/organizador/alterar-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const payload = (await response.json().catch(() => null)) as {
        changed?: boolean;
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.changed) {
        setPwErrorMessage(
          payload?.error?.message ?? "Não foi possível alterar sua senha.",
        );
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwSuccessMessage("Senha alterada com sucesso.");
    } catch {
      setPwErrorMessage("Falha de conexão ao alterar sua senha.");
    } finally {
      setPwSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-5">
      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs lg:col-span-3">
        <h2 className="text-lg font-bold text-[#122620]">
          Organizadores cadastrados ({organizers.length})
        </h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Todos os membros listados abaixo podem acessar o painel para gerenciar Campanhas.
        </p>

        <ul className="mt-5 divide-y divide-[#E2E8E2]">
          {organizers.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3.5"
            >
              <div>
                <p className="text-sm font-semibold text-[#122620]">
                  {item.name}
                  {item.id === currentOrganizerId ? (
                    <span className="ml-2 rounded-full bg-[#E8F5EC] px-2 py-0.5 text-xs font-semibold text-[#166534]">
                      Você
                    </span>
                  ) : null}
                  {item.isSuperAdmin ? (
                    <span className="ml-2 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#92400E]">
                      Super-Admin
                    </span>
                  ) : null}
                </p>
                <p className="text-xs text-[#4B5D56]">{item.email}</p>
                {item.organizations.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {item.organizations.map((org) => (
                      <span
                        key={org.organizationId}
                        className="rounded-full border border-[#DCE3DC] bg-[#F4F6F3] px-2 py-0.5 text-[11px] text-[#4C6057]"
                      >
                        {org.organizationName} (
                        {org.role === "ORG_MASTER" ? "Master" : "Visualizador"})
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
              <span className="text-xs text-[#4B5D56]">
                Desde {new Date(item.createdAt).toLocaleDateString("pt-BR")}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {canCreateOrganizer ? (
      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs lg:col-span-2">
        <h2 className="text-lg font-bold text-[#122620]">Adicionar Organizador</h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Cadastre outro responsável com e-mail único, senha e vínculo na organização.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {errorMessage}
            </div>
          ) : null}

          {successMessage ? (
            <div
              role="status"
              className="rounded-xl border border-[#BBF7D0] bg-[#E8F5EC] px-4 py-3 text-sm text-[#166534]"
            >
              {successMessage}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="new-organizer-name"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Nome completo
            </label>
            <input
              id="new-organizer-name"
              type="text"
              required
              minLength={3}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Ana Paula Souza"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="new-organizer-email"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              E-mail
            </label>
            <input
              id="new-organizer-email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nome@igreja.local"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="new-organizer-password"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Senha inicial (mínimo 6 caracteres)
            </label>
            <input
              id="new-organizer-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Defina uma senha segura"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          {managedOrganizations.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-organizer-org"
                  className="mb-1.5 block text-sm font-medium text-[#122620]"
                >
                  Organização
                </label>
                <select
                  id="new-organizer-org"
                  value={organizationId}
                  onChange={(event) => setOrganizationId(event.target.value)}
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                >
                  {currentOrganizer?.isSuperAdmin ? (
                    <option value="">Sem vínculo inicial</option>
                  ) : null}
                  {managedOrganizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="new-organizer-role"
                  className="mb-1.5 block text-sm font-medium text-[#122620]"
                >
                  Papel na Organização
                </label>
                <select
                  id="new-organizer-role"
                  value={organizationRole}
                  onChange={(event) =>
                    setOrganizationRole(event.target.value as OrganizationRole)
                  }
                  className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534]"
                >
                  <option value="ORG_VIEWER">Visualizador (vê campanhas)</option>
                  <option value="ORG_MASTER">Master (gerencia tudo da org)</option>
                </select>
              </div>
            </div>
          ) : null}

          {currentOrganizer?.isSuperAdmin ? (
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#122620]">
              <input
                type="checkbox"
                checked={isSuperAdmin}
                onChange={(event) => setIsSuperAdmin(event.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] accent-[#166534]"
              />
              <span>Conceder acesso de Super-Admin global</span>
            </label>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532D] disabled:opacity-60"
          >
            {submitting ? "Cadastrando..." : "Cadastrar Organizador"}
          </button>
        </form>
      </section>
      ) : null}
      </div>

      <section className="rounded-2xl border border-[#E2E8E2] bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-[#122620]">Alterar minha senha</h2>
        <p className="mt-1 text-sm text-[#4B5D56]">
          Atualize sua senha de acesso ao Painel do Organizador (recomendado após o primeiro login).
        </p>

        <form
          onSubmit={handlePasswordSubmit}
          className="mt-5 grid gap-4 md:grid-cols-3 md:items-end"
        >
          {pwErrorMessage ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 md:col-span-3"
            >
              {pwErrorMessage}
            </div>
          ) : null}

          {pwSuccessMessage ? (
            <div
              role="status"
              className="rounded-xl border border-[#BBF7D0] bg-[#E8F5EC] px-4 py-3 text-sm text-[#166534] md:col-span-3"
            >
              {pwSuccessMessage}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="current-organizer-password"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Senha atual
            </label>
            <input
              id="current-organizer-password"
              type="password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Digite sua senha atual"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="new-organizer-password-self"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Nova senha (mínimo 6 caracteres)
            </label>
            <input
              id="new-organizer-password-self"
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Nova senha"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div>
            <label
              htmlFor="confirm-organizer-password-self"
              className="mb-1.5 block text-sm font-medium text-[#122620]"
            >
              Confirmar nova senha
            </label>
            <input
              id="confirm-organizer-password-self"
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repita a nova senha"
              className="w-full rounded-xl border border-[#E2E8E2] bg-white px-3.5 py-2.5 text-sm text-[#122620] outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/15"
            />
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              disabled={pwSubmitting}
              className="inline-flex items-center justify-center rounded-xl border border-[#166534] bg-white px-5 py-2.5 text-sm font-semibold text-[#166534] transition-colors hover:bg-[#E8F5EC] disabled:opacity-60"
            >
              {pwSubmitting ? "Salvando nova senha..." : "Atualizar senha"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
