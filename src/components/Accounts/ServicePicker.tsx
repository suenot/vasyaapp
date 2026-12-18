import { For } from 'solid-js';
import { t } from '../../i18n';
import { SERVICES, serviceInfo, serviceName, type ServiceKind } from '../../services/accountServices';
import { ServiceIcon } from './ServiceIcon';
import './ServicePicker.css';

/** One button per network, from the shared catalog: the add-account chooser and Settings > Accounts show the same list. */
export const ServicePicker = (props: { onPick: (kind: ServiceKind) => void }) => (
  <div class="add-account-options">
    <For each={SERVICES}>
      {(kind) => (
        <button type="button" class="add-account-option" data-kind={kind} onClick={() => props.onPick(kind)}>
          <ServiceIcon kind={kind} size={40} />
          <span class="add-account-option-text">
            <strong>{serviceName(kind, t)}</strong>
            <small>{t(serviceInfo(kind).hintKey)}</small>
          </span>
        </button>
      )}
    </For>
  </div>
);
