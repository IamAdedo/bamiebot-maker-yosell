import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../lib/auth';

export function YoSellMark({ dark = false }: { dark?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-base sm:text-lg">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0b1220] shadow-xs sm:h-8 sm:w-8">
        <svg viewBox="0 0 64 64" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" aria-hidden="true">
          <path
            d="M14 20C14 15.58 17.58 12 22 12H42C46.42 12 50 15.58 50 20V36C50 40.42 46.42 44 42 44H29L17 52V42.4C15.14 40.62 14 38.12 14 35.3V20Z"
            stroke="#2563EB"
            strokeWidth="4.8"
            strokeLinejoin="round"
          />
          <path
            d="M25 28L30 33L40 22"
            stroke="#60A5FA"
            strokeWidth="4.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span
        className={`font-heading text-lg font-extrabold leading-none tracking-tight sm:text-[1.3rem] ${
          dark ? 'text-white' : 'text-[#0f172a]'
        }`}
      >
        Yo<span className="text-[#2563EB]">Sell</span>
      </span>
    </span>
  );
}

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleAnchor = (hash: string) => {
    setOpen(false);
    if (pathname === '/') {
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    navigate(`/#${hash}`);
    setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  };

  return (
    <header className="sticky top-0 z-40 bg-transparent px-3 py-3 sm:px-6 sm:py-4 lg:px-8 no-print">
      <div className="relative mx-auto flex w-full max-w-7xl items-center justify-between gap-2 sm:gap-4">
        {/* Left Floating Pill */}
        <div className="flex items-center rounded-full border border-gray-200/80 bg-white/95 px-3.5 py-2 shadow-sm backdrop-blur-md transition hover:shadow-md sm:px-5 sm:py-2.5">
          <Link to="/" aria-label="YoSell home" className="flex items-center focus:outline-none">
            <YoSellMark />
          </Link>
        </div>

        {/* Center Floating Pill */}
        <nav className="hidden items-center gap-7 rounded-full border border-gray-200/80 bg-white/95 px-7 py-3.5 text-sm font-semibold text-[#0f172a] shadow-sm backdrop-blur-md transition hover:shadow-md md:flex lg:gap-8 lg:px-8">
          <button
            type="button"
            onClick={() => handleAnchor('how-it-works')}
            className="transition hover:text-[#2563EB]"
          >
            How it works
          </button>
          <Link
            to="/stores"
            className={`transition hover:text-[#2563EB] ${
              pathname.startsWith('/store') ? 'text-[#2563EB]' : ''
            }`}
          >
            Stores
          </Link>
          <Link
            to="/pricing"
            className={`transition hover:text-[#2563EB] ${
              pathname === '/pricing' ? 'text-[#2563EB]' : ''
            }`}
          >
            Pricing
          </Link>
          <button
            type="button"
            onClick={() => handleAnchor('security')}
            className="transition hover:text-[#2563EB]"
          >
            Security
          </button>
          <button
            type="button"
            onClick={() => handleAnchor('faq')}
            className="transition hover:text-[#2563EB]"
          >
            FAQ
          </button>
        </nav>

        {/* Right Floating Pill */}
        <div className="hidden items-center gap-2 rounded-full border border-gray-200/80 bg-white/95 p-1.5 pl-4 shadow-sm backdrop-blur-md transition hover:shadow-md md:flex">
          {user ? (
            <>
              {user.role === 'super_admin' && (
                <Link
                  to="/admin"
                  className={`inline-flex items-center gap-1 pr-2 text-sm font-semibold transition hover:text-[#2563EB] ${
                    pathname === '/admin' ? 'text-[#2563EB]' : 'text-[#0f172a]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                  Admin
                </Link>
              )}
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-95"
              >
                Console
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={`pr-2 text-sm font-semibold transition hover:text-[#2563EB] ${
                  pathname === '/login' ? 'text-[#2563EB]' : 'text-[#0f172a]'
                }`}
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="inline-flex items-center justify-center rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#1D4ED8] active:scale-95"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        {/* Mobile Floating Hamburger */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Open navigation menu"
          className="inline-flex items-center justify-center rounded-full border border-gray-200/80 bg-white/95 p-2.5 text-gray-800 shadow-sm backdrop-blur-md transition hover:text-[#2563EB] focus:outline-none active:scale-95 md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Floating Dropdown Sheet */}
      {open && (
        <div className="mx-auto mt-2.5 max-w-7xl rounded-3xl border border-gray-200/90 bg-white/95 p-4 shadow-xl backdrop-blur-md md:hidden">
          <div className="flex flex-col gap-1 text-sm font-semibold text-[#0f172a]">
            <button
              type="button"
              onClick={() => handleAnchor('how-it-works')}
              className="rounded-xl px-3.5 py-2.5 text-left hover:bg-gray-100"
            >
              How it works
            </button>
            <Link
              to="/stores"
              onClick={() => setOpen(false)}
              className="rounded-xl px-3.5 py-2.5 hover:bg-gray-100"
            >
              Stores
            </Link>
            <Link
              to="/pricing"
              onClick={() => setOpen(false)}
              className="rounded-xl px-3.5 py-2.5 hover:bg-gray-100"
            >
              Pricing
            </Link>
            <button
              type="button"
              onClick={() => handleAnchor('security')}
              className="rounded-xl px-3.5 py-2.5 text-left hover:bg-gray-100"
            >
              Security
            </button>
            <button
              type="button"
              onClick={() => handleAnchor('faq')}
              className="rounded-xl px-3.5 py-2.5 text-left hover:bg-gray-100"
            >
              FAQ
            </button>
            {user ? (
              <>
                {user.role === 'super_admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3.5 py-2.5 text-[#2563EB] hover:bg-blue-50"
                  >
                    Founder Admin Panel
                  </Link>
                )}
                <Link
                  to="/dashboard"
                  onClick={() => setOpen(false)}
                  className="mt-2 rounded-full bg-[#2563EB] px-5 py-3 text-center text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
                >
                  Open Merchant Console
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3.5 py-2.5 hover:bg-gray-100"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setOpen(false)}
                  className="mt-2 rounded-full bg-[#2563EB] px-5 py-3 text-center text-sm font-bold text-white shadow-sm hover:bg-[#1D4ED8]"
                >
                  Get Started Free
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
