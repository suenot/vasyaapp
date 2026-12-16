import { useTranslation } from '../../i18n';

interface ChatSearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export const ChatSearchBar = ({ value, onChange }: ChatSearchBarProps) => {
  const { t } = useTranslation();
  return (
    <div className="search-container">
      <input
        type="text"
        className="search-input"
        placeholder={t('search')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
      />
    </div>
  );
};
