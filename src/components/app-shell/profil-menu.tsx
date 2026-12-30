"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, LogOut, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deconnexionAction } from "@/modules/auth/actions";
import { useShell } from "./app-shell";

export function initiales(nom: string) {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function ProfilMenu() {
  const t = useTranslations("header");
  const tAuth = useTranslations("auth");
  const tEsp = useTranslations("espace");
  const tRoles = useTranslations("roles");
  const { utilisateur, espaces } = useShell();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="focus-visible:ring-ring/50 ml-1 rounded-full outline-none focus-visible:ring-3"
        aria-label={t("profil")}
      >
        {utilisateur.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={utilisateur.photo} alt="" className="bg-muted size-9 rounded-full object-cover" />
        ) : (
          <span className="bg-brand text-primary-foreground grid size-9 place-items-center rounded-full text-[13px] font-semibold">
            {initiales(utilisateur.nom)}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="font-normal">
          <p className="text-foreground truncate text-sm font-semibold">{utilisateur.nom}</p>
          <p className="text-muted-foreground truncate text-xs">{utilisateur.contact}</p>
          <p className="text-muted-foreground mt-1 text-xs">
            {utilisateur.roles.map((r) => tRoles(r)).join(" · ")}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profil">
            <UserRound className="size-4" /> {t("profil")}
          </Link>
        </DropdownMenuItem>
        {espaces.length > 1 && (
          <DropdownMenuItem asChild>
            <Link href="/espace">
              <ArrowLeftRight className="size-4" /> {tEsp("changer")}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={() => void deconnexionAction()}>
          <LogOut className="size-4" /> {tAuth("deconnexion")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
