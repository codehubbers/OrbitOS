import { ChevronRightIcon } from '@heroicons/react/24/outline';
import { usePalette } from './palette';

// Shared building blocks for the Settings pages.

export function Toggle({ checked, onChange, disabled = false, label }) {
  const p = usePalette();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 disabled:opacity-50 ${
        checked ? p.toggleOn : p.toggleOff
      } ${p.focus}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full shadow transition-transform duration-200 motion-reduce:transition-none ${
          p.knob
        } ${
          checked
            ? 'translate-x-6 rtl:-translate-x-6'
            : 'translate-x-1 rtl:-translate-x-1'
        }`}
      />
    </button>
  );
}

export function PageHeader({ title, description }) {
  const p = usePalette();
  return (
    <header className="mb-6">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {description && (
        <p className={`mt-1 text-sm ${p.muted}`}>{description}</p>
      )}
    </header>
  );
}

export function SettingGroup({ title, children }) {
  const p = usePalette();
  return (
    <section className="mb-6">
      {title && (
        <h3 className={`mb-2 px-1 text-sm font-semibold ${p.muted}`}>
          {title}
        </h3>
      )}
      <div
        className={`overflow-hidden rounded-xl divide-y ${p.card} ${p.divider}`}
      >
        {children}
      </div>
    </section>
  );
}

// One setting: icon, title, short description and the control on the right.
// With onClick and no control, the whole row is a link to another page.
export function SettingRow({
  id,
  icon: Icon,
  title,
  description,
  children,
  onClick,
  highlighted = false,
}) {
  const p = usePalette();
  const body = (
    <>
      {Icon && (
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${p.iconWrap}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium leading-tight">{title}</span>
        {description && (
          <span className={`mt-0.5 block text-sm ${p.muted}`}>
            {description}
          </span>
        )}
      </span>
      {children && (
        <span className="flex shrink-0 items-center gap-2">{children}</span>
      )}
      {onClick && !children && (
        <ChevronRightIcon
          className={`h-5 w-5 rtl:rotate-180 ${p.muted}`}
          aria-hidden="true"
        />
      )}
    </>
  );
  const rowClass = `flex w-full items-center gap-4 px-4 py-3.5 text-start transition-shadow ${
    highlighted ? p.highlight : ''
  }`;

  if (onClick && !children) {
    return (
      <button
        id={id ? `setting-${id}` : undefined}
        type="button"
        onClick={onClick}
        className={`${rowClass} ${p.cardHover} ${p.focus}`}
      >
        {body}
      </button>
    );
  }
  return (
    <div id={id ? `setting-${id}` : undefined} className={rowClass}>
      {body}
    </div>
  );
}

export function Avatar({ user, size = 'md' }) {
  const p = usePalette();
  const sizes = {
    sm: 'h-9 w-9 text-sm',
    md: 'h-12 w-12 text-lg',
    lg: 'h-20 w-20 text-3xl',
  };
  const name = user?.displayName || user?.username || '?';
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold ${sizes[size]} ${p.avatar}`}
    >
      {user?.avatar ? (
        <img src={user.avatar} alt="" className="h-full w-full object-cover" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
