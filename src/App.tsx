import { useEffect, useRef, useState } from 'react';
import { CATALOG_ITEMS, MODELS_SHEET, PIECES_SHEET, type CatalogCategory } from './data/catalog';
import {
  DEFAULT_LIGHTING_MOOD,
  getLightingMoodConfig,
  normalizeLightingMood,
  type LightingMoodId,
} from './lib/lightingMoods';
import { RunwayAudioEngine } from './lib/runwayAudio';
import {
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  onAuthStateChanged,
  OperationType,
  query,
  serverTimestamp,
  setDoc,
  signInWithGoogle,
  signOutUser,
  testConnection,
  updateDoc,
  where,
  type User,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type AppTab } from './components/Header';
import { RunwayStage } from './components/RunwayStage';
import { AtelierScene } from './components/AtelierScene';
import { LookbookStudio } from './components/LookbookStudio';
import { ShopView } from './components/ShopView';
import { CartDrawer, SavedDrawer, SearchOverlay } from './components/Drawers';

const STORAGE_CART = 'maison_vell_cart_v1';
const STORAGE_SAVED = 'maison_vell_saved_v1';
const STORAGE_SOUND = 'maison_vell_sound_v1';
const STORAGE_LIGHTING = 'maison_vell_lighting_v1';

function loadLocalLightingMood(): LightingMoodId {
  try {
    return normalizeLightingMood(localStorage.getItem(STORAGE_LIGHTING));
  } catch {
    return DEFAULT_LIGHTING_MOOD;
  }
}

function loadLocalCart(): Record<number, number> {
  try {
    const raw = localStorage.getItem(STORAGE_CART);
    return raw ? (JSON.parse(raw) as Record<number, number>) : {};
  } catch {
    return {};
  }
}

function loadLocalSaved(): Set<number> {
  try {
    const raw = localStorage.getItem(STORAGE_SAVED);
    const arr = raw ? (JSON.parse(raw) as number[]) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('runway');
  const [activeDepartment, setActiveDepartment] = useState('Collections');
  const [activeLookIndex, setActiveLookIndex] = useState(0);
  const [shopLookFilter, setShopLookFilter] = useState<number | null>(null);
  const [shopCategory, setShopCategory] = useState<CatalogCategory | 'All'>('All');

  const [user, setUser] = useState<User | null>(null);
  const [cart, setCart] = useState<Record<number, number>>(loadLocalCart);
  const [savedSet, setSavedSet] = useState<Set<number>>(loadLocalSaved);

  const [cartOpen, setCartOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lightingMood, setLightingMood] = useState<LightingMoodId>(loadLocalLightingMood);
  const audioRef = useRef<RunwayAudioEngine | null>(null);

  useEffect(() => {
    const engine = new RunwayAudioEngine();
    audioRef.current = engine;
    try {
      const savedPref = localStorage.getItem(STORAGE_SOUND);
      if (savedPref === '1') {
        setSoundEnabled(true);
        engine.setEnabled(true);
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  function handleToggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      try {
        localStorage.setItem(STORAGE_SOUND, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleSelectLightingMood(mood: LightingMoodId) {
    setLightingMood(mood);
    try {
      localStorage.setItem(STORAGE_LIGHTING, mood);
    } catch {
      // ignore storage errors
    }
    const cfg = getLightingMoodConfig(mood);
    audioRef.current?.unlockIfEnabled();
    audioRef.current?.playSnapCue(cfg.cueLookIndex, 0.55, 0.25);
  }

  // Preload both sprite sheets and fonts before fading out the #f1f5fa cover
  useEffect(() => {
    let cancelled = false;
    const safety = window.setTimeout(() => {
      if (!cancelled) setReady(true);
    }, 4000);

    const decode = (url: string) =>
      new Promise<void>((resolve) => {
        const img = new Image();
        img.src = url;
        img.decode().then(() => resolve()).catch(() => resolve());
      });

    Promise.all([decode(MODELS_SHEET), decode(PIECES_SHEET)])
      .then(() => document.fonts.ready)
      .then(() => {
        if (!cancelled) {
          window.clearTimeout(safety);
          setReady(true);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(safety);
    };
  }, []);

  // Boot Firebase connectivity check & auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return unsub;
  }, []);

  // Sync user's saved pieces & cart from Firestore once signed in
  useEffect(() => {
    const uid = user?.uid;
    if (!uid) return;

    const savedPath = `users/${uid}/saved`;
    getDocs(query(collection(db, 'users', uid, 'saved'), where('ownerId', '==', uid), limit(50)))
      .then((snap) => {
        const next = new Set<number>();
        snap.forEach((d) => {
          const idx = d.data().itemIndex;
          if (typeof idx === 'number') next.add(idx);
        });
        setSavedSet(next);
      })
      .catch((err) => handleFirestoreError(err, OperationType.LIST, savedPath));

    const cartPath = `users/${uid}/cart`;
    getDocs(query(collection(db, 'users', uid, 'cart'), where('ownerId', '==', uid), limit(50)))
      .then((snap) => {
        const next: Record<number, number> = {};
        snap.forEach((d) => {
          const data = d.data();
          if (typeof data.itemIndex === 'number' && typeof data.quantity === 'number') {
            next[data.itemIndex] = data.quantity;
          }
        });
        setCart(next);
      })
      .catch((err) => handleFirestoreError(err, OperationType.LIST, cartPath));
  }, [user?.uid]);

  // Persist locally when signed out
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_CART, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart, user]);

  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(STORAGE_SAVED, JSON.stringify(Array.from(savedSet)));
    } catch {
      // ignore storage quota errors
    }
  }, [savedSet, user]);

  const totalCartCount = Object.values(cart).reduce((sum, n) => sum + n, 0);

  async function handleLoginClick() {
    try {
      if (user) {
        await signOutUser();
      } else {
        await signInWithGoogle();
      }
    } catch (err) {
      console.error('Auth error:', err);
    }
  }

  async function handleToggleSave(itemIndex: number) {
    const item = CATALOG_ITEMS[itemIndex];
    if (!item) return;
    const wasSaved = savedSet.has(itemIndex);
    setSavedSet((prev) => {
      const next = new Set(prev);
      if (wasSaved) next.delete(itemIndex);
      else next.add(itemIndex);
      return next;
    });

    if (user?.uid && user.emailVerified) {
      const docId = `item-${itemIndex}`;
      const path = `users/${user.uid}/saved/${docId}`;
      try {
        if (wasSaved) {
          await deleteDoc(doc(db, 'users', user.uid, 'saved', docId));
        } else {
          await setDoc(doc(db, 'users', user.uid, 'saved', docId), {
            ownerId: user.uid,
            itemIndex: item.index,
            name: item.name,
            price: item.price,
            lookNumber: item.lookNumber,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, wasSaved ? OperationType.DELETE : OperationType.CREATE, path);
      }
    }
  }

  async function handleUpdateCartQty(itemIndex: number, delta: number) {
    const item = CATALOG_ITEMS[itemIndex];
    if (!item) return;
    const prevQty = cart[itemIndex] || 0;
    const nextQty = Math.min(50, Math.max(0, prevQty + delta));
    setCart((prev) => {
      const next = { ...prev };
      if (nextQty <= 0) delete next[itemIndex];
      else next[itemIndex] = nextQty;
      return next;
    });

    if (user?.uid && user.emailVerified) {
      const docId = `item-${itemIndex}`;
      const path = `users/${user.uid}/cart/${docId}`;
      try {
        if (nextQty <= 0) {
          await deleteDoc(doc(db, 'users', user.uid, 'cart', docId));
        } else if (prevQty === 0) {
          await setDoc(doc(db, 'users', user.uid, 'cart', docId), {
            ownerId: user.uid,
            itemIndex: item.index,
            name: item.name,
            price: item.price,
            quantity: nextQty,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', user.uid, 'cart', docId), {
            quantity: nextQty,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  }

  async function handleRemoveFromCart(itemIndex: number) {
    const prevQty = cart[itemIndex] || 0;
    if (prevQty <= 0) return;
    await handleUpdateCartQty(itemIndex, -prevQty);
  }

  function handleSelectTab(tab: AppTab, category?: string) {
    setActiveTab(tab);
    if (tab === 'runway') {
      setActiveDepartment('Collections');
      setShopLookFilter(null);
    } else if (tab === 'maison') {
      setActiveDepartment('Our World');
    } else if (tab === 'lookbook') {
      setActiveDepartment('Lookbook');
    } else if (tab === 'shop') {
      if (category === 'Clothing' || category === 'Accessories') {
        setShopCategory(category);
        setActiveDepartment(category);
      } else {
        setShopCategory('All');
        setActiveDepartment('Collections');
      }
    }
  }

  function handleShopTheLook(lookNumber: number) {
    setShopLookFilter(lookNumber);
    setShopCategory('All');
    setActiveTab('shop');
  }

  return (
    <ErrorBoundary>
      <div className="mv-page" data-mood={activeTab === 'runway' ? lightingMood : undefined}>
        <Header
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          cartCount={totalCartCount}
          savedCount={savedSet.size}
          user={user}
          onLoginClick={handleLoginClick}
          onOpenSearch={() => setSearchOpen(true)}
          onOpenSaved={() => setSavedOpen(true)}
          onOpenCart={() => setCartOpen(true)}
          activeDepartment={activeDepartment}
        />

        {activeTab === 'runway' && (
          <RunwayStage
            savedSet={savedSet}
            onToggleSave={handleToggleSave}
            onAddToCart={(idx) => handleUpdateCartQty(idx, 1)}
            onShopTheLook={handleShopTheLook}
            initialLookIndex={activeLookIndex}
            onActiveLookChange={setActiveLookIndex}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            lightingMood={lightingMood}
            onSelectLightingMood={handleSelectLightingMood}
            onDragMotion={(input) => audioRef.current?.updateDragMotion(input)}
            onPassLook={(idx, dir, pan, intensity) => audioRef.current?.playPassCue(idx, dir, pan, intensity)}
            onSnapLook={(idx, pan) => audioRef.current?.playSnapCue(idx, 1, pan)}
            onUserGesture={() => audioRef.current?.unlockIfEnabled()}
          />
        )}

        {activeTab === 'maison' && (
          <AtelierScene
            activeLookIndex={activeLookIndex}
            onSelectLook={(idx) => {
              setActiveLookIndex(idx);
              audioRef.current?.playSnapCue(idx, 0.9, 0);
            }}
            onOpenLookbook={() => setActiveTab('lookbook')}
          />
        )}

        {activeTab === 'lookbook' && <LookbookStudio user={user} />}

        {activeTab === 'shop' && (
          <ShopView
            savedSet={savedSet}
            onToggleSave={handleToggleSave}
            onAddToCart={(idx) => handleUpdateCartQty(idx, 1)}
            initialFilterLook={shopLookFilter}
            initialCategory={shopCategory}
            user={user}
          />
        )}
      </div>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveFromCart}
        user={user}
        onLoginClick={handleLoginClick}
        onNavigateTab={handleSelectTab}
      />

      <SavedDrawer
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        savedSet={savedSet}
        onToggleSave={handleToggleSave}
        onAddToCart={(idx) => handleUpdateCartQty(idx, 1)}
      />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectLook={(lookIdx) => {
          setActiveLookIndex(lookIdx);
          setActiveTab('runway');
        }}
        onAddToCart={(idx) => handleUpdateCartQty(idx, 1)}
      />

      <div className={ready ? 'mv-wait gone' : 'mv-wait'} id="wait" aria-hidden="true" />
    </ErrorBoundary>
  );
}
