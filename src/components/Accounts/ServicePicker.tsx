import { useTranslation } from '../../i18n';
import { SERVICES, serviceInfo, serviceName, type ServiceKind } from '../../services/accountServices';
import './ServicePicker.css';

/** One button per network, from the shared catalog: the add-account chooser and Settings > Accounts show the same list. */
export const ServicePicker = ({ onPick }: { onPick: (kind: ServiceKind) => void }) => {
  const { t } = useTranslation();
  return (
    <div className="add-account-options">
      {SERVICES.map((kind) => (
        <button key={kind} type="button" className="add-account-option" data-kind={kind} onClick={() => onPick(kind)}>
          <strong>{serviceName(kind, t)}</strong>
          <small>{t(serviceInfo(kind).hintKey)}</small>
        </button>
      ))}
    </div>
  );
};
