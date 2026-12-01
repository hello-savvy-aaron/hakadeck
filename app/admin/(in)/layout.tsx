import { requireAdmin } from "@/lib/admin/auth";
import { PasskeyPrompt } from "@/components/admin/passkey-prompt";

// Everything signed-in lives under this layout; /admin/login sits outside it.
export default async function SignedIn({ children }: { children: React.ReactNode }) {
  const email = await requireAdmin();
  return (
    <>
      <header className="sticky top-0 z-10 bg-black text-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <span className="font-display text-lg font-bold tracking-tight">
            HAKA <span className="text-haka-sky">ADMIN</span>
          </span>
          <form action="/api/admin/auth/logout" method="post">
            <button
              className="h-12 px-2 text-sm text-white/70 hover:text-white"
              title={`Signed in as ${email}`}
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        <PasskeyPrompt />
        {children}
      </main>
    </>
  );
}
