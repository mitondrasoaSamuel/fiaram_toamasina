"use server";

import { cookies } from "next/headers";
import { COOKIE_LANGUE, estLangue } from "./config";

export async function changerLangueAction(langue: string) {
  if (!estLangue(langue)) return;
  (await cookies()).set(COOKIE_LANGUE, langue, {
    path: "/",
    sameSite: "lax",
    maxAge: 365 * 24 * 3600,
  });
}
