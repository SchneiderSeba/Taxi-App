import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled application error', error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main className="flex min-h-screen items-center justify-center ui-page p-6">
        <section className="ui-panel max-w-lg p-6 text-center">
          <p className="ui-badge" data-tone="danger">TaxiTrack</p>
          <h1 className="mt-3 ui-title">Algo salió mal</h1>
          <p className="mt-3 ui-muted">La aplicación encontró un error inesperado. Recarga la página para recuperar la sesión.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 ui-button ui-primary">
            Recargar aplicación
          </button>
        </section>
      </main>
    );
  }
}
