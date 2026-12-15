import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Ocurrió un error inesperado.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
        if (parsed.error) {
          friendlyMessage = `Error de sincronización${parsed.path ? ` (${parsed.path})` : ''}: ${parsed.error}`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--as-bg)] text-[var(--as-text)]">
          <div className="w-full max-w-md rounded-2xl border border-[var(--as-border)] bg-[var(--as-card)] p-6 text-center space-y-4">
            <h2 className="font-display text-2xl font-semibold">Algo interrumpió la sesión</h2>
            <p className="text-sm text-[var(--as-muted)] break-words">{friendlyMessage}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[var(--as-crimson)] px-4 py-2.5 text-sm font-medium text-white hover:bg-[var(--as-crimson-deep)] transition-colors"
            >
              Recargar A Solas
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
