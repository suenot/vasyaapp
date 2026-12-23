import { createSignal, onCleanup, Show } from 'solid-js';
import { appInstalled, nextInstallStep, openNamedAddress, promptInstall, trustAddress } from '../../services/installApp';
import { t } from '../../i18n';
import './InstallApp.css';

/** "Install the app" at the bottom of the rail: there while the browser can install the page and has not yet. */
export const InstallApp = () => {
  const [open, setOpen] = createSignal(false);
  const [state, setState] = createSignal<'idle' | 'waiting' | 'failed'>('idle');

  const title = () => (appInstalled() ? t('install_app_renew') : t('install_app'));

  const start = () => {
    const step = nextInstallStep();
    if (step === 'prompt') void promptInstall();
    else if (step === 'move') openNamedAddress();
    else if (step) setOpen(true);
  };

  const trust = async () => {
    setState('waiting');
    const trusted = await trustAddress().catch(() => false);
    if (trusted) openNamedAddress();
    else setState('failed');
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open()) {
      e.preventDefault();
      setOpen(false);
    }
  };
  window.addEventListener('keydown', onKey, true);
  onCleanup(() => window.removeEventListener('keydown', onKey, true));

  return (
    <Show when={nextInstallStep()}>
      <button class="icon-button rail-button" title={title()} aria-label={title()} onClick={start}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 4H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2" />
          <path d="M8 21h8M18 3v7M15 7.5l3 3 3-3" />
        </svg>
      </button>
      <Show when={open()}>
        <div class="install-overlay" onClick={() => setOpen(false)}>
          <div class="install-card" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.stopPropagation()}>
            <img src="/icon-192.png" width="64" height="64" alt="" />
            <h3 id="install-title">{title()}</h3>
            <Show when={nextInstallStep() === 'trust'} fallback={<p>{t('install_app_restart')}</p>}>
              <p>{t('install_app_trust')}</p>
              <Show when={state() === 'failed'}>
                <p class="install-error" role="alert">{t('install_app_failed')}</p>
              </Show>
              <button class="install-go" disabled={state() === 'waiting'} onClick={() => void trust()}>
                {state() === 'waiting' ? t('install_app_waiting') : t('login_continue')}
              </button>
            </Show>
            <button class="install-close" onClick={() => setOpen(false)}>{t('close')}</button>
          </div>
        </div>
      </Show>
    </Show>
  );
};
