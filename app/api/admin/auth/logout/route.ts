import { NextResponse } from "next/server";
import { endSession } from "@/lib/admin/auth";

export async function POST(req: Request) {
  await endSession();
  return NextResponse.redirect(new URL("/admin/login", req.url), 303);
}
