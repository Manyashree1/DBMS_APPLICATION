import React, { useState } from 'react';
import { Search, MapPin, Calendar, ChevronRight } from 'lucide-react';
import { FoundItem, Category, CampusLocation } from '../api';
import { ItemImage } from './ItemImage';

interface BrowseItemsViewProps {
  items: FoundItem[];
  categories: Category[];
  locations: CampusLocation[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  selectedLocation: string;
  setSelectedLocation: (loc: string) => void;
  onSelectItem: (item: FoundItem) => void;
}

export const BrowseItemsView: React.FC<BrowseItemsViewProps> = ({
  items,
  categories,
  locations,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  selectedLocation,
  setSelectedLocation,
  onSelectItem,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 12;

  const filteredItems = items
    .filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      return true;
    })
    .sort((a, b) => {
      const timeA = new Date(a.found_datetime).getTime();
      const timeB = new Date(b.found_datetime).getTime();
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

  const handleStatusChange = (val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6 py-6">
      {/* Title & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Browse Found Campus Property</h1>
          <p className="text-xs text-slate-500 mt-1">
            Displaying recovered campus items logged into official custody. Filter by category, building, or status.
          </p>
        </div>

        {/* Status Segmented Filters */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg shrink-0 overflow-x-auto">
          <button
            onClick={() => handleStatusChange('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${statusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            All Items
          </button>
          <button
            onClick={() => handleStatusChange('AVAILABLE')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${statusFilter === 'AVAILABLE' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            Available for Claim
          </button>
          <button
            onClick={() => handleStatusChange('RESERVED')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${statusFilter === 'RESERVED' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            Reserved
          </button>
          <button
            onClick={() => handleStatusChange('RETURNED')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${statusFilter === 'RETURNED' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            Returned
          </button>
        </div>
      </div>

      {/* Search, Category, Location & Date Sort Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search keyword in title or description..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div>
          <select
            value={selectedCategory}
            onChange={(e) => {
              setSelectedCategory(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Categories ({categories.length})</option>
            {categories.map((c) => (
              <option key={c.category_id} value={c.category_id.toString()}>
                {c.category_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={selectedLocation}
            onChange={(e) => {
              setSelectedLocation(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Campus Buildings ({locations.length})</option>
            {locations.map((loc) => (
              <option key={loc.location_id} value={loc.location_id.toString()}>
                {loc.building_name} · {loc.area_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'newest' | 'oldest');
              setCurrentPage(1);
            }}
            aria-label="Sort found items by date"
            className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="newest">Sort: Newest Found First</option>
            <option value="oldest">Sort: Oldest Found First</option>
          </select>
        </div>
      </div>

      {/* Grid of Found Item Cards */}
      {filteredItems.length === 0 ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-xl">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-slate-400 mb-3">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800">No matching found items found</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Try adjusting your search keywords, clearing location filters, or submit a new Lost Item report so FindIT can match it when found.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {paginatedItems.map((item) => (
              <div
                key={item.found_item_id}
                onClick={() => onSelectItem(item)}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer flex flex-col group"
              >
                <div className="h-44 bg-slate-100 relative overflow-hidden flex items-center justify-center">
                  <ItemImage
                    src={item.primary_image_url}
                    alt={item.item_title}
                    categoryName={item.category_name}
                    className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-200"
                  />
                  <div
                    className={`absolute top-2 right-2 px-2 py-0.5 text-[10px] font-semibold rounded shadow-xs ${
                      item.status === 'AVAILABLE'
                        ? 'bg-emerald-600 text-white'
                        : item.status === 'RESERVED'
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-700 text-white'
                    }`}
                  >
                    {item.status}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] font-semibold text-indigo-600 uppercase tracking-wider">
                      {item.category_name}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-1 line-clamp-1 group-hover:text-indigo-600 transition-colors">
                      {item.item_title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 leading-relaxed">
                      {item.public_description}
                    </p>
                  </div>

                  <div className="pt-3 mt-4 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{item.building_name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono tabular-nums">{new Date(item.found_datetime).toLocaleDateString()}</span>
                      </div>
                      <span className="text-xs font-semibold text-indigo-600 group-hover:translate-x-0.5 transition-transform flex items-center">
                        Details <ChevronRight className="w-3 h-3 ml-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200 text-xs text-slate-600">
            <div className="font-mono tabular-nums">
              Showing {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredItems.length)} of {filteredItems.length} items
            </div>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-medium hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Previous
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-3 py-1.5 rounded-lg font-mono tabular-nums font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      pageNum === safePage
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
                <button
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-medium hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
