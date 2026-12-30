"use client";

import { useTranslations } from "next-intl";
import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Notifications. Les sources (billets non payés avant un événement,
 * paiements non versés…) sont branchées aux phases 3 et 4.
 */
export function Notifications() {
  const t = useTranslations("header");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("notifications")}>
          <Bell className="size-[18px]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <p className="px-4 pt-3 pb-1 text-sm font-semibold">{t("notifications")}</p>
        <div className="flex flex-col items-center gap-2 px-6 py-8 text-center">
          <BellOff className="text-muted-foreground size-5" />
          <p className="text-muted-foreground text-sm">{t("aucuneNotification")}</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
