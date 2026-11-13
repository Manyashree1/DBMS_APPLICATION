import React from 'react';
import { Search, PlusCircle, CheckCircle, ArrowRight, MapPin } from 'lucide-react';
import { FoundItem } from '../api';
import { ItemImage } from './ItemImage';

interface LandingViewProps {
  onSearch: (query: string) => void;
  onNavigate: (tab: string) => void;
  recentFoundItems: FoundItem[];
  kpis: {
    totalLost: number;
    totalFound: number;
    recovered: number;
    activeRate: number;
  };
  onSelectItem: (item: FoundItem) => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onSearch,
  onNavigate,
  recentFoundItems,
  kpis,
  onSelectItem,
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchQuery);
    onNavigate('browse');
  };

  return (
    <div className="space-y-16 py-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl bg-slate-900 text-white p-8 md:p-14 shadow-lg border border-slate-800">
        <div className="relative z-10 max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-indigo-400 bg-indigo-950/60 border border-indigo-800/60 px-3 py-1 rounded-md">
            <span>FindIT · Campus Lost Property Recovery System</span>
          </div>

          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-tight text-white">
            Lost something on campus? <br />
            <span className="text-indigo-400">Let's find it.</span>
          </h1>

          <p className="text-slate-300 text-sm md:text-base leading-relaxed max-w-2xl">
            A centralized, relational campus platform replacing informal chat groups. Report lost belongings, log discovered items, answer private verification questions, and complete secure, verified handovers.
          </p>

          {/* Quick Search */}
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2 max-w-xl pt-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search found electronics, keys, ID cards, books..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-800/90 border border-slate-700 text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 placeholder-slate-400"
              />
            </div>
            <button
              type="submit"
              className="py-2.5 px-5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              Search Catalog
            </button>
          </form>

          {/* Action CTAs */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={() => onNavigate('report-lost')}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-sm transition-colors flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Report Lost Item</span>
            </button>
            <button
              onClick={() => onNavigate('report-found')}
              className="px-5 py-2.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors flex items-center gap-2"
            >
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Report Found Item</span>
            </button>
            <button
              onClick={() => onNavigate('dbms-doc')}
              className="px-4 py-2.5 text-xs font-medium text-slate-400 hover:text-white transition-colors flex items-center gap-1.5"
            >
              <span>Explore MySQL 3NF Architecture</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* SQL-Driven Live Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="text-xs text-slate-500 font-medium">Reported Lost Items</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{kpis.totalLost}</div>
          <div className="text-[11px] text-slate-400 mt-1">Stored in `lost_reports`</div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="text-xs text-slate-500 font-medium">Discovered Found Items</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{kpis.totalFound}</div>
          <div className="text-[11px] text-slate-400 mt-1">Logged in `found_items`</div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="text-xs text-slate-500 font-medium">Verified Handovers</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1 font-mono tabular-nums">{kpis.recovered}</div>
          <div className="text-[11px] text-slate-400 mt-1">Logged in `handover_records`</div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <div className="text-xs text-slate-500 font-medium">Campus Recovery Rate</div>
          <div className="text-2xl font-bold text-indigo-600 mt-1 font-mono tabular-nums">{kpis.activeRate}%</div>
          <div className="text-[11px] text-slate-400 mt-1">SQL Aggregate Ratio</div>
        </div>
      </section>

      {/* Recently Found Items Showcase */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Recently Recovered on Campus</h2>
            <p className="text-xs text-slate-500 mt-0.5">Found items in active campus custody waiting for owner claims</p>
          </div>
          <button
            onClick={() => onNavigate('browse')}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
          >
            <span>View All Catalog Items</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {recentFoundItems.slice(0, 4).map((item) => (
            <div
              key={item.found_item_id}
              onClick={() => onSelectItem(item)}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer flex flex-col"
            >
              <div className="h-40 bg-slate-100 relative overflow-hidden flex items-center justify-center">
                <ItemImage
                  src={item.primary_image_url}
                  alt={item.item_title}
                  categoryName={item.category_name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-semibold bg-white/90 text-slate-800 rounded shadow-xs">
                  {item.status}
                </div>
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">{item.category_name}</div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-1 line-clamp-1">{item.item_title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.public_description}</p>
                </div>
                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-1 truncate max-w-[140px]">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{item.building_name}</span>
                  </div>
                  <span className="font-mono text-indigo-600 font-medium">Claim →</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works Section */}
      <section className="bg-slate-50 border border-slate-200 rounded-2xl p-8">
        <h2 className="text-xl font-bold text-slate-900 tracking-tight text-center mb-8">
          The FindIT 4-Step Recovery Workflow
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-sm mb-3">1</div>
            <h3 className="text-sm font-semibold text-slate-900">Report Loss or Discovery</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Submit description, category, and date. Private distinguishing details remain hidden from public view.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-sm mb-3">2</div>
            <h3 className="text-sm font-semibold text-slate-900">Deterministic Match</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Backend algorithm evaluates category, campus building, date proximity, and keywords to suggest matches.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-sm mb-3">3</div>
            <h3 className="text-sm font-semibold text-slate-900">Ownership Verification</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Claimants answer security questions. Administrators verify answers and approve claims via atomic row locks.
            </p>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 font-bold flex items-center justify-center text-sm mb-3">4</div>
            <h3 className="text-sm font-semibold text-slate-900">Recorded Handover</h3>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Staff logs physical handover in a single SQL transaction. Item status updates to RETURNED with permanent receipt.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
