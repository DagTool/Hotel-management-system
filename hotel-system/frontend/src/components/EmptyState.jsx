export default function EmptyState({ icon: Icon, title, description, children }) {
  return (
    <div className="px-5 py-12 text-center">
      <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700" aria-hidden="true">
        <Icon size={22} />
      </div>
      <p className="text-sm font-semibold text-surface-900">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-surface-600">{description}</p>}
      {children && <div className="mt-4 flex justify-center">{children}</div>}
    </div>
  );
}
