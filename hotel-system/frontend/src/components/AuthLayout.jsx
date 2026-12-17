export default function AuthLayout({ title, description, wide, children }) {
  return (
    <main className="auth-shell">
      <section className={`auth-card ${wide ? 'max-w-lg' : 'max-w-md'}`} aria-labelledby="auth-title">
        <header className="mb-6">
          <div className="mb-5 flex items-center gap-2.5 text-sm font-bold text-primary-900">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary-100" aria-hidden="true">
              <span className="app-logo size-8" />
            </span>
            Hotel System
          </div>
          <h1 id="auth-title" className="text-2xl font-bold tracking-tight text-surface-900">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-surface-600">{description}</p>}
        </header>
        {children}
      </section>
    </main>
  );
}
