import { Component, ReactNode } from 'react';
import { useTranslation } from '../i18n';

const ErrorFallback = ({ message, onRetry }: { message?: string; onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div style={{ padding: 20, color: 'var(--text-secondary)' }}>
      <h3>{t('something_went_wrong')}</h3>
      <pre style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{message}</pre>
      <button onClick={onRetry}>{t('try_again')}</button>
    </div>
  );
};

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? (
        <ErrorFallback message={this.state.error?.message} onRetry={() => this.setState({ hasError: false, error: null })} />
      );
    }
    return this.props.children;
  }
}
