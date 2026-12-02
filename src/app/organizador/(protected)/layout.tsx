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
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="border-b border-[#E2E8E2] bg-[#F8F9F6]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Link
              href="/organizador"
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#122620] hover:bg-white"
            >
              Campanhas
            </Link>
            <Link
              href="/organizador/dashboard"
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-[#166534] hover:bg-white"
            >
              Dashboard
            </Link>
            <Link
              href="/organizador/campanhas/nova"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4B5D56] hover:bg-white hover:text-[#122620]"
            >
              Nova Campanha
            </Link>
            <Link
              href="/organizador/equipe"
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#4B5D56] hover:bg-white hover:text-[#122620]"
            >
              Equipe
            </Link>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right text-xs">
              <p className="font-semibold text-[#122620]">{organizer.name}</p>
              <p className="text-[#4B5D56]">{organizer.email}</p>
            </div>
            <OrganizerLogoutButton />
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}
