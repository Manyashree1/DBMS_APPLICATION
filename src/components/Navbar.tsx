import React from 'react';
import { ShieldCheck, Database, LogIn, UserCheck, Search, PlusCircle, CheckCircle2 } from 'lucide-react';
import { User } from '../api';

interface NavbarProps {
  currentUser: User | null;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  databaseEngine?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  onOpenLogin,
  onLogout,
  databaseEngine,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2 text-left focus:outline-none"
            >
              <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg shadow-sm">
                F
              </div>
              <div>
                <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">FindIT</span>
                <span className="hidden sm:inline-block ml-2 text-xs text-slate-500 font-medium">Campus Recovery</span>
              </div>
            </button>
          </div>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              onClick={() => setActiveTab('browse')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${activeTab === 'browse' ? 'text-indigo-600 font-semibold' : ''}`}
            >
              Browse Found Items
            </button>
            <button
              onClick={() => setActiveTab('report-lost')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${activeTab === 'report-lost' ? 'text-indigo-600 font-semibold' : ''}`}
            >
              Report Lost
            </button>
            <button
              onClick={() => setActiveTab('report-found')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${activeTab === 'report-found' ? 'text-indigo-600 font-semibold' : ''}`}
            >
              Report Found
            </button>

            {currentUser && (
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 ${activeTab === 'dashboard' ? 'text-indigo-600 font-semibold' : ''}`}
              >
                {currentUser.role === 'ADMIN' ? 'Admin Console' : currentUser.role === 'STAFF' ? 'Staff Desk' : 'My Dashboard'}
              </button>
            )}

            <button
              onClick={() => setActiveTab('dbms-doc')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${activeTab === 'dbms-doc' ? 'text-indigo-600 font-semibold' : ''}`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>DBMS Schema & 3NF</span>
            </button>
          </nav>

          {/* Zone 3: Primary Action / User Profile */}
          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <div className="hidden sm:block text-right">
                  <div className="text-xs font-semibold text-slate-900 leading-tight">{currentUser.full_name}</div>
                  <div className="text-[11px] text-slate-500 font-mono tracking-tight">{currentUser.role} · {currentUser.campus_email}</div>
                </div>
                <button
                  onClick={onLogout}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={onOpenLogin}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In / Demo Accounts</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
