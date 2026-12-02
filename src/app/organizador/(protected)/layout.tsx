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
            <Link
              href="/organizador/campanhas/nova"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4C6057] transition-colors hover:bg-white hover:text-[#0F231B]"
            >
              Nova campanha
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
              <p className="font-semibold text-[#0F231B]">{organizer.name}</p>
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
