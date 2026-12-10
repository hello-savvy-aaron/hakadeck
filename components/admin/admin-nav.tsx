"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// Only sections that exist. Post and Settings join when they're built (ADMIN-PLAN Phase 3).
const LINKS = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/leads", label: "Leads" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1" aria-label="Admin">
      {LINKS.map((l) => {
        const on = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
            className={`flex h-11 items-center rounded-lg px-2.5 text-[15px] sm:px-3.5 ${on ? "bg-neutral-900 font-semibold text-white" : "text-neutral-400 hover:text-haka-sky"}`}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
