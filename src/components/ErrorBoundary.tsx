import { Errored } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { t } from '../i18n';

const ErrorFallback = (props: { message?: string; onRetry: () => void }) => (
  <div style={{ 'padding': '20px', 'color': 'var(--text-secondary)' }}>
    <h3>{t('something_went_wrong')}</h3>
    <pre style={{ 'font-size': '12px', 'white-space': 'pre-wrap' }}>{props.message}</pre>
    <button onClick={props.onRetry}>{t('try_again')}</button>
  </div>
);

interface Props {
  children: JSX.Element;
  fallback?: JSX.Element;
}

export function ErrorBoundary(props: Props) {
  return (
    <Errored
      fallback={(err, reset) => {
        console.error('[ErrorBoundary]', err());
        return props.fallback ?? (
          <ErrorFallback message={(err() as Error | undefined)?.message ?? String(err())} onRetry={reset} />
        );
      }}
    >
      {props.children}
    </Errored>
  );
}
