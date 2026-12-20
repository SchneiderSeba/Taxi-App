import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center ui-page p-6">
      <section className="ui-panel max-w-lg p-5 text-center">
        <p className="ui-badge" data-tone="warning">Error 404</p>
        <h1 className="mt-3 ui-title">Esta ruta no existe</h1>
        <p className="mt-3 ui-muted">Puedes volver al panel del conductor o buscar un taxi como cliente.</p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/" className="ui-button ui-primary">Ir al inicio</Link>
          <Link to="/customer" className="ui-button">Buscar conductor</Link>
        </div>
      </section>
    </main>
  );
}
