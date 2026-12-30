"use server";

import { revalidatePath } from "next/cache";
import { actionProtegee } from "@/modules/auth/garde-action";
import { parametresService } from ".";
import { parametresSchema } from "./schemas";

export async function modifierParametresAction(entree: unknown) {
  const r = await actionProtegee("admin.parametres", parametresSchema, entree, (d, u) =>
    parametresService.modifier(d, u.id),
  );
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
