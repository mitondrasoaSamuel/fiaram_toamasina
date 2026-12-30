import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui-kit/message-page";

export default async function AccesRefuse() {
  const [t, th] = await Promise.all([getTranslations("acces"), getTranslations("header")]);
  return (
    <MessagePage icon={ShieldAlert} title={t("titre")} text={t("texte")}>
      <Button asChild>
        <Link href="/espace">{th("accueil")}</Link>
      </Button>
    </MessagePage>
  );
}
