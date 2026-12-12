import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BadgeCheck, MapPin, Package, Search, Store } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { api, type DirectoryStore } from '../lib/api';

const CATEGORIES = [
  'All',
  'Fashion & Tech',
  'Fashion & Apparel',
  'Electronics & Tech',
  'Food & Catering',
  'Beauty & Skincare',
];

export function StoresDirectoryPage() {
  const [stores, setStores] = useState<DirectoryStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getStores({ q: query.trim() || undefined, category })
      .then((res) => {
        if (active) setStores(res.stores || []);
      })
      .catch(() => {
        if (active) setStores([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, category]);

  return (
    <div className="min-h-screen bg-[#fcfcfc] light-dot-grid text-[#0f172a]">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[#1D4ED8]">
              <Store className="h-3.5 w-3.5" />
              VERIFIED DIRECTORY
            </span>
            <h1 className="mt-3 font-heading text-3xl tracking-tight text-[#0f172a] sm:text-5xl">
              Stores on YoSell
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">
              Shop directly from Nigerian brands with live branch stock, WhatsApp checkout, and
              cryptographic QR receipts.
            </p>
          </div>
          <Link
            to="/signup"
            className="inline-flex items-center justify-center rounded-full bg-[#2563EB] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8]"
          >
            List Your Store Free
          </Link>
        </div>

        {/* Search & Category Filter */}
        <div className="mt-7 flex flex-col gap-3 rounded-3xl border border-gray-200/90 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search stores, cities, or categories (e.g. Lagos, Skincare, Tech)..."
              className="w-full rounded-2xl border border-gray-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 focus:border-[#2563EB] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  category === cat
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Store Cards */}
        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-56 animate-pulse rounded-3xl border border-gray-200 bg-white p-6" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-gray-300 bg-white p-12 text-center">
            <p className="font-heading text-xl text-slate-800">No stores matched your filter</p>
            <p className="mt-1 text-sm text-slate-500">
              Try clearing your search or list your own business on YoSell today.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {stores.map((store) => (
              <Link
                key={store.id}
                to={`/store/${store.slug}`}
                className="group flex flex-col justify-between rounded-3xl border border-gray-200/90 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-[#2563EB]/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0b1220] font-heading text-base text-[#60A5FA]">
                      {store.name
                        .split(' ')
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {Boolean(store.verified) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D4ED8]">
                          <BadgeCheck className="h-3.5 w-3.5" />
                          Verified
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-600">
                        {store.plan}
                      </span>
                    </div>
                  </div>

                  <h2 className="mt-4 font-heading text-xl text-[#0f172a] group-hover:text-[#2563EB]">
                    {store.name}
                  </h2>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {store.tagline}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                      <MapPin className="h-3.5 w-3.5 text-[#2563EB]" />
                      {store.city}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                      <Package className="h-3.5 w-3.5 text-[#2563EB]" />
                      {store.productCount} items
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-gray-100 pt-3.5 text-xs font-bold text-[#2563EB]">
                  <span>{store.category}</span>
                  <span className="inline-flex items-center gap-1 transition group-hover:translate-x-0.5">
                    Open Storefront
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
