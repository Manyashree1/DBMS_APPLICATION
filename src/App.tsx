import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { LandingView } from './components/LandingView';
import { BrowseItemsView } from './components/BrowseItemsView';
import { ItemDetailModal } from './components/ItemDetailModal';
import { ReportLostForm, ReportFoundForm } from './components/ReportForms';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { DbmsDocumentationView } from './components/DbmsDocumentationView';
import { api, User, FoundItem, Category, CampusLocation, setAuthToken } from './api';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<string>('home');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // App Catalog Data
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [selectedItem, setSelectedItem] = useState<FoundItem | null>(null);
  const [databaseEngine, setDatabaseEngine] = useState<string>('MySQL 8.0 / SQLite');

  const [kpis, setKpis] = useState({
    totalLost: 0,
    totalFound: 0,
    recovered: 0,
    activeRate: 0,
  });

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');

  // Initial Load
  useEffect(() => {
    checkCurrentUser();
    loadCatalogData();

    const handleExpired = () => {
      setCurrentUser(null);
    };
    window.addEventListener('findit:auth-expired', handleExpired);
    return () => window.removeEventListener('findit:auth-expired', handleExpired);
  }, []);

  // Reload found items when filters change
  useEffect(() => {
    fetchFoundItems();
  }, [searchQuery, selectedCategory, selectedLocation]);

  const checkCurrentUser = async () => {
    try {
      const res = await api.get('/auth/session');
      if (res.data.success && res.data.authenticated && res.data.user) {
        setCurrentUser(res.data.user);
      } else {
        setCurrentUser(null);
      }
    } catch {
      setCurrentUser(null);
    }
  };

  const loadCatalogData = async () => {
    try {
      const [catRes, locRes, healthRes, statsRes] = await Promise.all([
        api.get('/categories'),
        api.get('/locations'),
        api.get('/health'),
        api.get('/stats/public'),
      ]);

      if (catRes.data.success) setCategories(catRes.data.data);
      if (locRes.data.success) setLocations(locRes.data.data);
      if (healthRes.data.databaseEngine) setDatabaseEngine(healthRes.data.databaseEngine);
      if (statsRes.data.success && statsRes.data.data) {
        setKpis({
          totalLost: statsRes.data.data.totalLost ?? 0,
          totalFound: statsRes.data.data.totalFound ?? 0,
          recovered: statsRes.data.data.recovered ?? 0,
          activeRate: statsRes.data.data.recoveryRate ?? 0,
        });
      }
    } catch (err) {
      console.error('Failed to load initial catalog data:', err);
    }
  };

  const fetchFoundItems = async () => {
    try {
      const params: any = {};
      if (searchQuery) params.search = searchQuery;
      if (selectedCategory) params.categoryId = selectedCategory;
      if (selectedLocation) params.locationId = selectedLocation;

      const res = await api.get('/found-items', { params });
      if (res.data.success) {
        setFoundItems(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch found items:', err);
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setAuthToken(null);
      setCurrentUser(null);
      setActiveTab('home');
    }
  };

  const handleSelectItemById = async (itemId: number) => {
    try {
      const res = await api.get(`/found-items/${itemId}`);
      if (res.data.success) {
        setSelectedItem(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load item:', err);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      {/* Universal Top Navigation */}
      <Navbar
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenLogin={() => setIsAuthModalOpen(true)}
        onLogout={handleLogout}
        databaseEngine={databaseEngine}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        {activeTab === 'home' && (
          <LandingView
            onSearch={(query) => {
              setSearchQuery(query);
              setActiveTab('browse');
            }}
            onNavigate={(tab) => {
              if ((tab === 'report-lost' || tab === 'report-found') && !currentUser) {
                setIsAuthModalOpen(true);
              }
              setActiveTab(tab);
            }}
            recentFoundItems={foundItems}
            kpis={kpis}
            onSelectItem={(item) => handleSelectItemById(item.found_item_id)}
          />
        )}

        {activeTab === 'browse' && (
          <BrowseItemsView
            items={foundItems}
            categories={categories}
            locations={locations}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            selectedLocation={selectedLocation}
            setSelectedLocation={setSelectedLocation}
            onSelectItem={(item) => handleSelectItemById(item.found_item_id)}
          />
        )}

        {activeTab === 'report-lost' && (
          <ReportLostForm
            categories={categories}
            locations={locations}
            onReportCreated={() => {
              loadCatalogData();
              setActiveTab('dashboard');
            }}
            onOpenLogin={() => setIsAuthModalOpen(true)}
            isLoggedIn={!!currentUser}
          />
        )}

        {activeTab === 'report-found' && (
          <ReportFoundForm
            categories={categories}
            locations={locations}
            onReportCreated={(targetTab) => {
              fetchFoundItems();
              loadCatalogData();
              setActiveTab(targetTab || 'browse');
            }}
            onOpenLogin={() => setIsAuthModalOpen(true)}
            isLoggedIn={!!currentUser}
          />
        )}

        {activeTab === 'dashboard' && (
          <>
            {currentUser?.role === 'ADMIN' || currentUser?.role === 'STAFF' ? (
              <AdminDashboard
                currentUser={currentUser}
                locations={locations}
                onOpenItemDetail={handleSelectItemById}
                onDataMutated={() => {
                  fetchFoundItems();
                  loadCatalogData();
                }}
              />
            ) : currentUser ? (
              <StudentDashboard
                currentUser={currentUser}
                onNavigate={(tab) => setActiveTab(tab)}
                onInspectItem={handleSelectItemById}
                onUserUpdated={(updatedUser) => setCurrentUser(updatedUser)}
              />
            ) : (
              <div className="py-16 text-center space-y-4">
                <h2 className="text-xl font-bold text-slate-800">Authentication Required</h2>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Sign in with a student, staff, or admin account to access personal dashboards and reports.
                </p>
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm"
                >
                  Open Sign In Dialog
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'dbms-doc' && <DbmsDocumentationView />}
      </main>

      {/* Item Detail & Claim Modal */}
      <ItemDetailModal
        item={selectedItem}
        currentUser={currentUser}
        onClose={() => setSelectedItem(null)}
        onOpenLogin={() => setIsAuthModalOpen(true)}
        onClaimSubmitted={() => {
          setSelectedItem(null);
          fetchFoundItems();
          loadCatalogData();
          setActiveTab('dashboard');
        }}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          fetchFoundItems();
          loadCatalogData();
        }}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900">FindIT</span>
            <span>· Campus Lost Property Recovery & Ownership Verification System</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono">
            <span>RDBMS: MySQL 8.0 InnoDB</span>
            <span>·</span>
            <span>3NF Normalization</span>
            <span>·</span>
            <span>AES-256-GCM Verification</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
