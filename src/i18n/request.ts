import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { COOKIE_LANGUE, estLangue, LANGUE_DEFAUT } from "./config";

/** Langue choisie par cookie (pas de préfixe de langue dans les URL). */
export default getRequestConfig(async () => {
  const v = (await cookies()).get(COOKIE_LANGUE)?.value;
  const locale = estLangue(v) ? v : LANGUE_DEFAUT;
  return {
    locale,
    timeZone: "Indian/Antananarivo",
    messages: (await import(`./messages/${locale}.json`)).default,
  };
});
