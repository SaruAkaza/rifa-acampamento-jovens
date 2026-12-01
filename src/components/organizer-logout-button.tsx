"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function OrganizerLogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/organizador/logout", { method: "POST" });
      router.push("/organizador/login");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="rounded-lg border border-[#E2E8E2] bg-white px-3 py-1.5 text-xs font-semibold text-[#4B5D56] transition-colors hover:bg-[#F8F9F6] hover:text-[#122620] disabled:opacity-60"
    >
      {loading ? "Saindo..." : "Sair"}
    </button>
  );
}
