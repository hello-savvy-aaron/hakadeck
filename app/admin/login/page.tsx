import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/auth";
import { LoginForm } from "@/components/admin/login-form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (await currentAdmin()) redirect("/admin");
  const { expired } = await searchParams;
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-12">
      <h1 className="font-display text-4xl font-bold tracking-tight">
        HAKA <span className="text-haka-teal">ADMIN</span>
      </h1>
      <p className="mt-2 mb-8 text-neutral-500">For Pete and Aaron.</p>
      {expired && (
        <p className="mb-4 border-l-4 border-black pl-3 text-sm">That link has expired or was already used. Send a new code.</p>
      )}
      <LoginForm />
    </main>
  );
}
