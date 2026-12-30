import type messages from "./messages/fr.json";
import type { Langue } from "./config";

declare module "next-intl" {
  interface AppConfig {
    Locale: Langue;
    Messages: typeof messages;
  }
}
