import { requireAdmin } from "@/lib/admin/auth";
import { AdminNav } from "@/components/admin/admin-nav";

// Everything signed-in lives under this layout; /admin/login sits outside it.
// The header is shared; each section brings its own page background
// (the dashboard is black, the leads screens are white: see (light)/layout.tsx).
export default async function SignedIn({ children }: { children: React.ReactNode }) {
  const email = await requireAdmin();
  return (
    <>
      <header className="sticky top-0 z-10 border-b border-neutral-800 bg-black text-white">
        <div className="mx-auto flex max-w-[1200px] items-center gap-3 px-4 py-2 sm:gap-7 sm:px-6">
          <span className="font-display text-xl font-extrabold sm:text-2xl tracking-tight">HAKA</span>
          <AdminNav />
          <div className="flex-1" />
          <form action="/api/admin/auth/logout" method="post">
            <button className="h-11 px-2 text-sm text-neutral-400 hover:text-white" title={`Signed in as ${email}`}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      {children}
    </>
  );
}
