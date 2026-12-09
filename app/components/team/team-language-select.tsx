import { useTranslation } from "react-i18next";
import { SearchSelect } from "~/components/notebook/search-select";
import { LANGUAGE_NAMES } from "~/i18n/language-names";
import { TEAM_LOCALES, type TeamLocale } from "~/lib/api/workspaces";

/** The four languages invitation emails can go out in, each by its own name. */
export function TeamLanguageSelect({
  value,
  onChange,
  ariaLabel,
  className,
}: {
  value: TeamLocale;
  onChange: (locale: TeamLocale) => void;
  ariaLabel: string;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <SearchSelect
      value={value}
      options={TEAM_LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))}
      onChange={(v) => onChange(v as TeamLocale)}
      searchPlaceholder={t("settings.members.languageSearch")}
      ariaLabel={ariaLabel}
      className={className}
    />
  );
}
