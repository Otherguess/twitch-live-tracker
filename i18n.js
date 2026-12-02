// Ordre du sélecteur d’après les heures regardées sur Twitch sur 30 jours (Streams Charts, 2 décembre 2026).
const languageNames = {
  en: "English",
  ru: "Русский",
  de: "Deutsch",
  es: "Español",
  fr: "Français",
  ja: "日本語",
  "pt-BR": "Português (Brasil)",
  "pt-PT": "Português (Portugal)"
};
const extensionApi = globalThis.browser ?? globalThis.chrome;
const nativeI18n = extensionApi?.runtime?.id && extensionApi.i18n;
const nativeLanguage = nativeI18n?.getMessage?.("catalogLanguage") || "fr";
const browserLanguage = nativeI18n?.getUILanguage?.() || nativeLanguage;
const browserLocale = {
  language: nativeLanguage,
  format: browserLanguage.split("-")[0] === nativeLanguage.split("-")[0] ? browserLanguage : nativeLanguage,
  message: (key, value) => nativeI18n.getMessage(key, value)
};
const catalogCache = new Map();

async function loadCatalog(language) {
  const directory = language.replace("-", "_");
  const response = await fetch(extensionApi.runtime.getURL(`_locales/${directory}/messages.json`));
  if (!response.ok) throw new Error(`Invalid locale: ${language}`);
  const entries = await response.json();
  return {
    language,
    format: language,
    message(key, value = "") {
      const entry = entries[key];
      // Each parameterized message in these catalogs takes one substitution.
      return entry.message.replace(/\$\w+\$/g, () => value);
    }
  };
}

function getLocalization(preference) {
  if (!Object.hasOwn(languageNames, preference)) return browserLocale;
  if (!catalogCache.has(preference)) {
    catalogCache.set(preference, loadCatalog(preference).catch(error => {
      catalogCache.delete(preference);
      throw error;
    }));
  }
  return catalogCache.get(preference);
}

let pageLocale = browserLocale;
let localizedDocument = false;
let numberFormat = new Intl.NumberFormat(pageLocale.format);
let compareLogins = new Intl.Collator(pageLocale.format, { sensitivity: "base" }).compare;

function message(key, substitution) {
  return pageLocale.message(key, substitution);
}

function localizeDocument(locale) {
  if (localizedDocument && pageLocale === locale) return false;
  pageLocale = locale;
  localizedDocument = true;
  numberFormat = new Intl.NumberFormat(locale.format);
  compareLogins = new Intl.Collator(locale.format, { sensitivity: "base" }).compare;
  document.documentElement.lang = locale.language;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    const text = message(element.dataset.i18n);
    if (element.dataset.i18nAttr) {
      for (const name of element.dataset.i18nAttr.split(" ")) element.setAttribute(name, text);
    } else {
      element.textContent = text;
    }
  }
  return true;
}
