import { useState } from 'react';
import { Minus, Plus, Search, Trash2, X } from 'lucide-react';
import {
  CATALOG_ITEMS,
  PIECES_SHEET,
  PIECE_SHEET_H,
  PIECE_SHEET_W,
  RUNWAY_LOOKS,
} from '../data/catalog';
import { formatCurrency } from '../lib/runwayMath';
import type { User } from '../lib/firebase';
import type { AppTab } from './Header';
import { SpriteCrop } from './SpriteCrop';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: Record<number, number>;
  onUpdateQty: (itemIndex: number, delta: number) => void;
  onRemove: (itemIndex: number) => void;
  user: User | null;
  onLoginClick: () => void;
  onNavigateTab: (tab: AppTab) => void;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemove,
  user,
  onLoginClick,
  onNavigateTab,
}: CartDrawerProps) {
  if (!open) return null;

  const entries = Object.entries(cart)
    .map(([k, qty]) => ({ item: CATALOG_ITEMS[Number(k)], qty }))
    .filter((e) => e.item && e.qty > 0);
  const subtotal = entries.reduce((sum, e) => sum + e.item.priceValue * e.qty, 0);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#16191f]/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
        className="flex h-full w-full max-w-md flex-col bg-white border-l border-[#e6ebf0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e6ebf0] px-6 py-5">
          <h2 className="wide text-xs tracking-[0.16em]">Shopping Bag</h2>
          <button type="button" onClick={onClose} aria-label="Close bag">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile navigation shortcuts inside drawer so mobile header stays exact */}
        <div className="flex flex-wrap gap-3 border-b border-[#e6ebf0] bg-[#f6f9fc] px-6 py-3 md:hidden">
          {(['runway', 'maison', 'lookbook', 'shop'] as AppTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                onNavigateTab(t);
                onClose();
              }}
              className="wide text-[9.5px] tracking-[0.12em] text-[#16191f]"
            >
              {t === 'maison' ? 'The Maison' : t}
            </button>
          ))}
          <button
            type="button"
            onClick={onLoginClick}
            className="wide ml-auto text-[9.5px] tracking-[0.12em] text-[#737b86]"
          >
            {user ? 'Sign out' : 'Login'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {entries.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#737b86]">Your bag is empty.</p>
          ) : (
            entries.map(({ item, qty }) => (
              <div key={item.index} className="flex gap-4 border-b border-[#e6ebf0] pb-5">
                <div className="h-24 w-20 shrink-0 bg-[#f3f6fa] p-2">
                  <SpriteCrop
                    href={PIECES_SHEET}
                    x0={item.x0}
                    y0={item.y0}
                    w={item.x1 - item.x0}
                    h={item.y1 - item.y0}
                    sheetW={PIECE_SHEET_W}
                    sheetH={PIECE_SHEET_H}
                    className="h-full w-full"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <h3 className="wide text-[10px] tracking-[0.12em]">{item.name}</h3>
                    <p className="mt-1 text-xs text-[#737b86] tabular-nums">{item.price}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center border border-[#e6ebf0]">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => onUpdateQty(item.index, -1)}
                        className="p-1.5"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="px-3 text-xs tabular-nums">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => onUpdateQty(item.index, 1)}
                        className="p-1.5"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => onRemove(item.index)}
                      className="text-[#737b86] hover:text-[#16191f]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-[#e6ebf0] px-6 py-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="wide text-[10px] tracking-[0.14em] text-[#737b86]">Subtotal</span>
            <span className="text-sm font-medium tabular-nums">{formatCurrency(subtotal)}</span>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onLoginClick}
              className="wide w-full border border-[#e6ebf0] py-2.5 text-[10px] tracking-[0.14em] text-[#737b86] hover:text-[#16191f]"
            >
              Sign in to sync bag
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}

interface SavedDrawerProps {
  open: boolean;
  onClose: () => void;
  savedSet: Set<number>;
  onToggleSave: (itemIndex: number) => void;
  onAddToCart: (itemIndex: number) => void;
}

export function SavedDrawer({ open, onClose, savedSet, onToggleSave, onAddToCart }: SavedDrawerProps) {
  if (!open) return null;
  const items = Array.from(savedSet)
    .map((i) => CATALOG_ITEMS[i])
    .filter(Boolean);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#16191f]/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Saved Pieces"
        className="flex h-full w-full max-w-md flex-col bg-white border-l border-[#e6ebf0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e6ebf0] px-6 py-5">
          <h2 className="wide text-xs tracking-[0.16em]">Saved Pieces</h2>
          <button type="button" onClick={onClose} aria-label="Close saved">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {items.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#737b86]">No pieces saved yet.</p>
          ) : (
            items.map((item) => (
              <div key={item.index} className="flex items-center gap-4 border-b border-[#e6ebf0] pb-4">
                <div className="h-20 w-16 shrink-0 bg-[#f3f6fa] p-2">
                  <SpriteCrop
                    href={PIECES_SHEET}
                    x0={item.x0}
                    y0={item.y0}
                    w={item.x1 - item.x0}
                    h={item.y1 - item.y0}
                    sheetW={PIECE_SHEET_W}
                    sheetH={PIECE_SHEET_H}
                    className="h-full w-full"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="wide truncate text-[10px] tracking-[0.12em]">{item.name}</h3>
                  <p className="mt-1 text-xs text-[#737b86]">Look {item.lookNumber} · {item.price}</p>
                  <div className="mt-2 flex gap-4">
                    <button
                      type="button"
                      onClick={() => onAddToCart(item.index)}
                      className="wide text-[9.5px] tracking-[0.12em] border-b border-[#16191f]"
                    >
                      Add to Bag
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleSave(item.index)}
                      className="wide text-[9.5px] tracking-[0.12em] text-[#737b86]"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onSelectLook: (lookIndex: number) => void;
  onAddToCart: (itemIndex: number) => void;
}

export function SearchOverlay({ open, onClose, onSelectLook, onAddToCart }: SearchOverlayProps) {
  const [term, setTerm] = useState('');
  if (!open) return null;

  const q = term.trim().toLowerCase();
  const matchedLooks = RUNWAY_LOOKS.filter(
    (l) => !q || `look ${l.number}`.includes(q) || l.label.toLowerCase().includes(q)
  );
  const matchedItems = CATALOG_ITEMS.filter(
    (i) => !q || i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-40 bg-[#16191f]/30 flex items-start justify-center pt-20 px-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search RAI&CO."
        className="w-full max-w-2xl bg-white border border-[#e6ebf0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#e6ebf0] px-5 py-4">
          <Search className="h-4 w-4 text-[#737b86]" />
          <label htmlFor="mv-search" className="sr-only">
            Search looks and pieces
          </label>
          <input
            id="mv-search"
            autoFocus
            type="text"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search pieces, silhouettes, or look number…"
            className="flex-1 text-sm text-[#16191f] outline-none"
          />
          <button type="button" onClick={onClose} aria-label="Close search">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-5 grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="wide text-[10px] tracking-[0.14em] text-[#737b86] mb-3">Runway Looks</h3>
            <div className="space-y-2">
              {matchedLooks.map((l) => (
                <button
                  key={l.number}
                  type="button"
                  onClick={() => {
                    onSelectLook(l.index);
                    onClose();
                  }}
                  className="block w-full text-left border-b border-[#e6ebf0] pb-2 hover:text-[#737b86]"
                >
                  <p className="wide text-[10px] tracking-[0.12em]">Look {l.number}</p>
                  <p className="text-xs text-[#737b86]">{l.label}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="wide text-[10px] tracking-[0.14em] text-[#737b86] mb-3">Pieces</h3>
            <div className="space-y-2">
              {matchedItems.map((i) => (
                <div key={i.index} className="flex items-center justify-between border-b border-[#e6ebf0] pb-2">
                  <div>
                    <p className="wide text-[10px] tracking-[0.12em]">{i.name}</p>
                    <p className="text-xs text-[#737b86]">{i.price}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onAddToCart(i.index);
                      onClose();
                    }}
                    className="wide text-[9.5px] tracking-[0.12em] border-b border-[#16191f]"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
