import { useEffect, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import {
  CATALOG_ITEMS,
  PIECES_SHEET,
  PIECE_SHEET_H,
  PIECE_SHEET_W,
  RUNWAY_LOOKS,
  type CatalogCategory,
} from '../data/catalog';
import {
  collection,
  db,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type User,
} from '../lib/firebase';
import { SpriteCrop } from './SpriteCrop';

interface ShopViewProps {
  savedSet: Set<number>;
  onToggleSave: (itemIndex: number) => void;
  onAddToCart: (itemIndex: number) => void;
  initialFilterLook?: number | null;
  initialCategory?: CatalogCategory | 'All';
  user: User | null;
}

interface StylistMsg {
  id: string;
  role: 'user' | 'assistant';
  mode: 'fast' | 'deep';
  text: string;
  thoughtSummary?: string;
}

export function ShopView({
  savedSet,
  onToggleSave,
  onAddToCart,
  initialFilterLook = null,
  initialCategory = 'All',
  user,
}: ShopViewProps) {
  const [lookFilter, setLookFilter] = useState<number | null>(initialFilterLook);
  const [categoryFilter, setCategoryFilter] = useState<CatalogCategory | 'All'>(initialCategory);

  const [mode, setMode] = useState<'fast' | 'deep'>('fast');
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<StylistMsg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      mode: 'fast',
      text: 'Ask about fit, layering, or pairing across Spring Summer 2027 Looks 15 through 20.',
    },
  ]);
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');

  useEffect(() => {
    setLookFilter(initialFilterLook);
  }, [initialFilterLook]);

  useEffect(() => {
    setCategoryFilter(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;
    const path = `users/${uid}/messages`;
    getDocs(query(collection(db, 'users', uid, 'messages'), orderBy('createdAt', 'asc'), limit(30)))
      .then((snap) => {
        if (snap.empty) return;
        const rows: StylistMsg[] = [];
        snap.forEach((d) => {
          const data = d.data();
          rows.push({
            id: d.id,
            role: data.role,
            mode: data.mode,
            text: data.text,
          });
        });
        setMessages(rows);
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      });
  }, [user?.uid]);

  const filtered = CATALOG_ITEMS.filter((item) => {
    if (lookFilter !== null && item.lookNumber !== lookFilter) return false;
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    return true;
  });

  async function persistMessage(msg: StylistMsg) {
    if (!user?.uid || !user.emailVerified) return;
    const path = `users/${user.uid}/messages/${msg.id}`;
    try {
      await setDoc(doc(db, 'users', user.uid, 'messages', msg.id), {
        ownerId: user.uid,
        role: msg.role,
        mode: msg.mode,
        text: msg.text.slice(0, 6000),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;
    setChatError('');
    setInput('');
    const userMsg: StylistMsg = {
      id: `m-${Date.now()}-u`,
      role: 'user',
      mode,
      text: prompt,
    };
    setMessages((prev) => [...prev, userMsg]);
    void persistMessage(userMsg);

    setSending(true);
    try {
      const endpoint = mode === 'deep' ? '/api/stylist/deep' : '/api/stylist/fast';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || 'Unable to reach stylist right now.');
        return;
      }
      const reply: StylistMsg = {
        id: `m-${Date.now()}-a`,
        role: 'assistant',
        mode,
        text: data.text,
        thoughtSummary: data.thoughtSummary || undefined,
      };
      setMessages((prev) => [...prev, reply]);
      void persistMessage(reply);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Network error.');
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="h-full overflow-y-auto bg-[#f6f9fc]">
      <div className="mx-auto grid max-w-[1440px] gap-8 px-6 py-8 md:px-12 lg:grid-cols-12">
        {/* Product catalog */}
        <section className="lg:col-span-8">
          <div className="flex flex-col gap-4 border-b border-[#e6ebf0] pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="wide text-[10px] tracking-[0.16em] text-[#737b86]">
                Spring Summer 2027 · {filtered.length} pieces
              </p>
              <h2 className="wide mt-1.5 text-xl tracking-[0.16em] text-[#16191f]">
                Collection Archive
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'Clothing', 'Accessories'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`wide px-3 py-1.5 text-[9.5px] tracking-[0.12em] transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#16191f] text-white'
                      : 'border border-[#e6ebf0] bg-white text-[#737b86] hover:text-[#16191f]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLookFilter(null)}
              className={`wide px-2.5 py-1 text-[9.5px] tracking-[0.12em] ${
                lookFilter === null ? 'bg-[#16191f] text-white' : 'text-[#737b86] hover:text-[#16191f]'
              }`}
            >
              All Looks
            </button>
            {RUNWAY_LOOKS.map((l) => (
              <button
                key={l.number}
                type="button"
                onClick={() => setLookFilter(l.number)}
                className={`wide px-2.5 py-1 text-[9.5px] tracking-[0.12em] ${
                  lookFilter === l.number ? 'bg-[#16191f] text-white' : 'text-[#737b86] hover:text-[#16191f]'
                }`}
              >
                Look {l.number}
              </button>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((item) => {
              const isSaved = savedSet.has(item.index);
              return (
                <article
                  key={item.index}
                  className="relative flex flex-col border border-[#e6ebf0] bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] tracking-[0.08em] text-[#737b86]">
                      Look {item.lookNumber} · {item.category}
                    </span>
                    <button
                      type="button"
                      aria-pressed={isSaved}
                      aria-label={`Save ${item.name}`}
                      onClick={() => onToggleSave(item.index)}
                      className="h-5 w-5 text-[#16191f]"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-full w-full"
                        style={{
                          fill: isSaved ? '#d8a7a0' : 'none',
                          stroke: isSaved ? '#b98179' : 'currentColor',
                          strokeWidth: 1.4,
                        }}
                      >
                        <path d="M12 20S3.5 15 3.5 9A4.6 4.6 0 0 1 12 6.6 4.6 4.6 0 0 1 20.5 9C20.5 15 12 20 12 20Z" />
                      </svg>
                    </button>
                  </div>

                  <div className="my-4 h-44 w-full">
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

                  <div className="mt-auto flex items-end justify-between gap-2 pt-3 border-t border-[#e6ebf0]">
                    <div>
                      <h3 className="wide text-[10px] tracking-[0.12em] text-[#16191f]">
                        {item.name}
                      </h3>
                      <p className="mt-1 text-xs text-[#737b86] tabular-nums">{item.price}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(item.index)}
                      className="wide shrink-0 bg-[#16191f] px-3 py-1.5 text-[9.5px] tracking-[0.12em] text-white"
                    >
                      Add
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Atelier Stylist Panel (Fast vs High Thinking) */}
        <aside className="lg:col-span-4 flex flex-col border border-[#e6ebf0] bg-white lg:sticky lg:top-6 lg:h-[calc(100svh-190px)]">
          <div className="border-b border-[#e6ebf0] px-5 py-4">
            <h3 className="wide text-[11px] tracking-[0.16em] text-[#16191f]">Atelier Stylist</h3>
            <div className="mt-3 flex border border-[#e6ebf0]">
              <button
                type="button"
                onClick={() => setMode('fast')}
                className={`wide flex-1 py-2 text-[9.5px] tracking-[0.12em] transition-colors ${
                  mode === 'fast' ? 'bg-[#16191f] text-white' : 'bg-white text-[#737b86] hover:bg-[#f1f5fa]'
                }`}
              >
                Fast
              </button>
              <button
                type="button"
                onClick={() => setMode('deep')}
                className={`wide flex-1 py-2 text-[9.5px] tracking-[0.12em] transition-colors ${
                  mode === 'deep' ? 'bg-[#16191f] text-white' : 'bg-white text-[#737b86] hover:bg-[#f1f5fa]'
                }`}
              >
                Deep Thinking
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#737b86]">
              {mode === 'fast'
                ? 'Quick pairing notes with low latency.'
                : 'Extended reasoning for full-wardrobe planning.'}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 p-5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={m.role === 'user' ? 'ml-6 bg-[#f1f5fa] p-3.5 text-xs leading-relaxed text-[#16191f]' : 'mr-2 border-b border-[#e6ebf0] pb-3.5 text-xs leading-relaxed text-[#16191f]'}
              >
                <p className="mb-1 text-[10px] text-[#737b86]">
                  {m.role === 'user' ? 'You' : m.mode === 'deep' ? 'Stylist · Deep' : 'Stylist · Fast'}
                </p>
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.thoughtSummary && (
                  <details className="mt-2 text-[11px] text-[#737b86]">
                    <summary className="cursor-pointer">Reasoning notes</summary>
                    <p className="mt-1 whitespace-pre-wrap">{m.thoughtSummary}</p>
                  </details>
                )}
              </div>
            ))}
            {sending && (
              <p className="text-xs text-[#737b86]">
                {mode === 'deep' ? 'Considering silhouettes and pairings…' : 'Replying…'}
              </p>
            )}
            {chatError && (
              <div role="alert" className="border border-[#d8a7a0] bg-[#fdf6f5] p-3 text-xs leading-relaxed text-[#7c3d34]">
                {chatError}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="border-t border-[#e6ebf0] p-4 flex gap-2">
            <label htmlFor="stylist-input" className="sr-only">
              Ask the stylist
            </label>
            <input
              id="stylist-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Pair Look 15 for an evening gala…"
              className="flex-1 border border-[#e6ebf0] bg-[#f6f9fc] px-3 py-2 text-xs text-[#16191f]"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send message"
              className="flex items-center justify-center bg-[#16191f] px-3.5 py-2 text-white disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </aside>
      </div>
    </main>
  );
}
