import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessagePage } from "@/components/ui-kit/message-page";

export default async function NotFound() {
  const [t, th] = await Promise.all([getTranslations("acces"), getTranslations("header")]);
  return (
    <MessagePage icon={FileQuestion} title={t("introuvable")} text={t("introuvableTexte")}>
      <Button asChild>
        <Link href="/">{th("accueil")}</Link>
      </Button>
    </MessagePage>
  );
}
