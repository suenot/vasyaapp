import { t } from '../../i18n';

interface ChatSearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export const ChatSearchBar = (props: ChatSearchBarProps) => (
  <div class="search-container">
    <input
      type="text"
      class="search-input"
      placeholder={t('search')}
      value={props.value}
      onInput={(e) => props.onChange(e.currentTarget.value)}
      autocomplete="off"
      autocorrect="off"
      autocapitalize="off"
      spellcheck={false}
    />
  </div>
);
