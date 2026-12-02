"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function OrganizerLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/organizador/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;

      if (!response.ok) {
        setErrorMessage(
          payload?.error?.message ?? "Não foi possível entrar. Verifique seus dados.",
        );
        return;
      }

      router.push("/organizador");
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao tentar entrar. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="organizer-email"
          className="mb-1.5 block text-sm font-medium text-[#0F231B]"
        >
          E-mail do organizador
        </label>
        <input
          id="organizer-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="organizador@igreja.local"
          className="w-full rounded-xl border border-[#DCE3DC] bg-white px-3.5 py-2.5 text-sm text-[#0F231B] outline-none focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
        />
      </div>

      <div>
        <label
          htmlFor="organizer-password"
          className="mb-1.5 block text-sm font-medium text-[#0F231B]"
        >
          Senha
        </label>
        <input
          id="organizer-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Digite sua senha"
          className="w-full rounded-xl border border-[#DCE3DC] bg-white px-3.5 py-2.5 text-sm text-[#0F231B] outline-none focus:border-[#146C43] focus:ring-2 focus:ring-[#146C43]/15"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center rounded-xl bg-[#146C43] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0F5434] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Entrando..." : "Entrar no painel"}
      </button>
    </form>
  );
}
