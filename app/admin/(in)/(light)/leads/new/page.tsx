import Link from "next/link";
import { AddLeadForm } from "@/components/admin/add-lead-form";

export const metadata = { title: "Add lead" };

export default function NewLead() {
  return (
    <div className="pb-10">
      <Link href="/admin/leads" className="-ml-1 inline-flex h-10 items-center text-sm text-neutral-500">← Leads</Link>
      <h1 className="mt-1 mb-1 font-display text-3xl font-bold">Add a lead</h1>
      <p className="mb-5 text-sm text-neutral-600">A phone call, a referral, someone who saw the truck. Name and a way to reach them is enough.</p>
      <AddLeadForm />
    </div>
  );
}
