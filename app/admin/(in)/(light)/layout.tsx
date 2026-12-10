import { PasskeyPrompt } from "@/components/admin/passkey-prompt";

// The leads screens: white, one phone-width column.
export default function Light({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
      <PasskeyPrompt />
      {children}
    </main>
  );
}
