import type { User } from '../lib/firebase';

export type AppTab = 'runway' | 'maison' | 'lookbook' | 'shop';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab, category?: string) => void;
  cartCount: number;
  savedCount: number;
  user: User | null;
  onLoginClick: () => void;
  onOpenSearch: () => void;
  onOpenSaved: () => void;
  onOpenCart: () => void;
  activeDepartment: string;
}

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'runway', label: 'Runway' },
  { id: 'maison', label: 'The Maison' },
  { id: 'lookbook', label: 'Lookbook' },
  { id: 'shop', label: 'Shop' },
];

const DEPARTMENTS: Array<{ label: string; tab: AppTab; category?: string }> = [
  { label: 'Collections', tab: 'runway' },
  { label: 'Clothing', tab: 'shop', category: 'Clothing' },
  { label: 'Lookbook', tab: 'lookbook' },
  { label: 'Beauty', tab: 'lookbook' },
  { label: 'Accessories', tab: 'shop', category: 'Accessories' },
  { label: 'Our World', tab: 'maison' },
];

export function Header({
  activeTab,
  onSelectTab,
  cartCount,
  savedCount,
  user,
  onLoginClick,
  onOpenSearch,
  onOpenSaved,
  onOpenCart,
  activeDepartment,
}: HeaderProps) {
  const shortName = user?.displayName ? user.displayName.split(' ')[0] : 'Account';

  return (
    <header className="mv-header">
      <div className="mv-r1">
        <button
          type="button"
          className="mv-brand wide"
          aria-label="RAI&CO."
          onClick={() => onSelectTab('runway')}
        >
          RAI&amp;CO.
        </button>

        <nav className="mv-tabs wide" aria-label="Sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={activeTab === t.id ? 'on' : undefined}
              aria-current={activeTab === t.id ? 'page' : undefined}
              onClick={() => onSelectTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="mv-acct wide">
          <button type="button" onClick={onLoginClick} aria-label={user ? 'Sign out' : 'Login'}>
            {user ? shortName : 'Login'}
          </button>
          <button type="button" onClick={onOpenSearch} aria-label="Search">
            <svg viewBox="0 0 24 24">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onOpenSaved}
            aria-label={`Saved (${savedCount})`}
          >
            <svg viewBox="0 0 24 24">
              <path d="M12 20S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.5 9C20.5 15 12 20 12 20Z" />
            </svg>
          </button>
          <button type="button" onClick={onOpenCart} aria-label="Bag">
            <svg viewBox="0 0 24 24">
              <path d="M5 8h14l1 13H4Z" />
              <path d="M9 10V6a3 3 0 0 1 6 0v4" />
            </svg>
          </button>
          <button type="button" onClick={onOpenCart} aria-label={`Cart (${cartCount})`}>
            Cart (<span id="cart">{cartCount}</span>)
          </button>
        </div>
      </div>

      <nav className="mv-r2 wide" aria-label="Departments">
        {DEPARTMENTS.map((dept) => (
          <button
            key={dept.label}
            type="button"
            className={activeDepartment === dept.label ? 'on' : undefined}
            onClick={() => onSelectTab(dept.tab, dept.category)}
          >
            {dept.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
