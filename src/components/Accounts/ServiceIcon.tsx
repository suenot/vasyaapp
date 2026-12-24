import { Match, Switch } from 'solid-js';
import type { ServiceKind } from '../../services/accountServices';
import './ServiceIcon.css';

/** TikTok's note, drawn three times: cyan and red show at the edges of the white one. */
const NOTE =
  'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z';

/** A network's mark on a disc of its colour, for the rail's add menu, the add-account picker and
 * the Telegram sign-in dialog. */
export const ServiceIcon = (props: { kind: ServiceKind; size?: number }) => (
  <svg
    class="service-icon"
    data-kind={props.kind}
    width={props.size ?? 32}
    height={props.size ?? 32}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <circle class="service-icon-disc" cx="12" cy="12" r="12" />
    <Switch>
      <Match when={props.kind === 'telegram'}>
        <path
          class="service-icon-glyph"
          d="M16.906 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"
        />
      </Match>
      <Match when={props.kind === 'whatsapp'}>
        <path
          class="service-icon-line"
          d="M12 5.4a6.6 6.6 0 0 0-5.68 9.96L5.4 18.6l3.33-.88A6.6 6.6 0 1 0 12 5.4z"
        />
        <path
          class="service-icon-glyph"
          transform="translate(8.55 8.55) scale(0.29)"
          d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"
        />
      </Match>
      <Match when={props.kind === 'discord'}>
        <path
          class="service-icon-glyph"
          d="M8.1 7.4c1.2-.5 2.5-.8 3.9-.8s2.7.3 3.9.8c1 1.6 1.6 3.5 1.7 5.7-.9.8-2 1.3-3.2 1.7l-.6-1.1c.4-.2.8-.4 1.1-.6-1.2.5-2.5.7-3.8.7s-2.6-.2-3.8-.7c.3.2.7.4 1.1.6l-.6 1.1c-1.2-.4-2.3-.9-3.2-1.7.1-2.2.7-4.1 1.7-5.7z"
        />
        <circle class="service-icon-eye" cx="9.7" cy="12.2" r="1.05" />
        <circle class="service-icon-eye" cx="14.3" cy="12.2" r="1.05" />
      </Match>
      <Match when={props.kind === 'linkedin'}>
        <circle class="service-icon-glyph" cx="7.9" cy="8" r="1.3" />
        <path
          class="service-icon-glyph"
          d="M6.8 10.3h2.2v6.7H6.8zM10.6 10.3h2.1v.95c.4-.65 1.1-1.1 2.1-1.1 1.8 0 2.6 1.1 2.6 3V17h-2.2v-3.4c0-.95-.35-1.55-1.15-1.55-.85 0-1.25.6-1.25 1.55V17h-2.2z"
        />
      </Match>
      <Match when={props.kind === 'x'}>
        <path
          class="service-icon-glyph"
          transform="translate(6.5 6.5) scale(0.46)"
          d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"
        />
      </Match>
      <Match when={props.kind === 'instagram'}>
        <rect class="service-icon-line" x="6.2" y="6.2" width="11.6" height="11.6" rx="3.4" />
        <circle class="service-icon-line" cx="12" cy="12" r="2.8" />
        <circle class="service-icon-glyph" cx="15.3" cy="8.7" r="0.85" />
      </Match>
      <Match when={props.kind === 'pinterest'}>
        <path
          class="service-icon-glyph"
          d="M7.647 23.149c-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146z"
        />
      </Match>
      <Match when={props.kind === 'tiktok'}>
        <path class="service-icon-cyan" transform="translate(5.55 5.6) scale(0.52)" d={NOTE} />
        <path class="service-icon-red" transform="translate(6.45 6.3) scale(0.52)" d={NOTE} />
        <path class="service-icon-glyph" transform="translate(6 5.95) scale(0.52)" d={NOTE} />
      </Match>
      <Match when={props.kind === 'email'}>
        <rect class="service-icon-line" x="6.2" y="7.8" width="11.6" height="8.4" rx="1.6" />
        <path class="service-icon-line" d="M6.9 8.8 12 12.6l5.1-3.8" />
      </Match>
    </Switch>
  </svg>
);
