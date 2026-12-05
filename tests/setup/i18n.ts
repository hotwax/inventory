import { createI18n } from "vue-i18n";
import messages from "@/locales";

export function createTestI18n() {
  return createI18n({
    legacy: false,
    locale: "en-US",
    fallbackLocale: "en-US",
    messages,
  });
}
