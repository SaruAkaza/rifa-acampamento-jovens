import Link from "next/link";
import { OrganizerLogoutButton } from "@/components/organizer-logout-button";
import { requireAuthenticatedOrganizerPage } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProtectedOrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const organizer = await requireAuthenticatedOrganizerPage();
  const canManageAnyOrg =
    organizer.isSuperAdmin ||
    organizer.organizations.some((m) => m.role === "ORG_MASTER");

  return (
    <div className="min-h-[calc(100vh-8rem)]">
      <div className="border-b border-[#DCE3DC] bg-[#EEF2ED]/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <Link
              href="/organizador"
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#0F231B] transition-colors hover:bg-white"
            >
              Campanhas
            </Link>
            <Link
              href="/organizador/dashboard"
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#146C43] transition-colors hover:bg-white"
            >
              Dashboard
            </Link>
            {canManageAnyOrg ? (
              <Link
                href="/organizador/campanhas/nova"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
              >
                Nova campanha
              </Link>
            ) : null}
            <Link
              href="/organizador/organizacoes"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
            >
              Organizações
            </Link>
            <Link
              href="/organizador/equipe"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
            >
              Equipe
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right text-xs">
              <p className="font-semibold text-[#0F231B]">
                {organizer.name}
                {organizer.isSuperAdmin ? (
                  <span className="ml-1.5 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                    Super-Admin
                  </span>
                ) : null}
              </p>
              <p className="text-[#4C6057]">{organizer.email}</p>
            </div>
            <OrganizerLogoutButton />
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
