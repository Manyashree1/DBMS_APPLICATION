import React, { useState, useEffect } from 'react';
import {
  Shield,
  RefreshCw,
  ArrowLeftRight,
  PackageCheck,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { api, User as AuthUser, Claim, CampusLocation } from '../api';

interface AdminDashboardProps {
  currentUser: AuthUser;
  locations: CampusLocation[];
  onOpenItemDetail: (itemId: number) => void;
  onDataMutated?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  locations,
  onOpenItemDetail,
  onDataMutated,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'claims' | 'handover' | 'inventory' | 'custody' | 'users'>('overview');
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [foundInventory, setFoundInventory] = useState<any[]>([]);
  const [custodyLogs, setCustodyLogs] = useState<any[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Verification & Decision modal states
  const [selectedClaim, setSelectedClaim] = useState<Claim | null>(null);
  const [verificationData, setVerificationData] = useState<any[]>([]);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);

  // Handover execution states
  const [handoverClaim, setHandoverClaim] = useState<Claim | null>(null);
  const [handoverLocationId, setHandoverLocationId] = useState(locations[0]?.location_id || 1);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [submittingHandover, setSubmittingHandover] = useState(false);

  // Custody transfer modal (Transaction 3)
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferItemId, setTransferItemId] = useState<number>(0);
  const [transferLocationId, setTransferLocationId] = useState(locations[0]?.location_id || 1);
  const [transferAction, setTransferAction] = useState<'DEPOSITED' | 'TRANSFERRED'>('TRANSFERRED');
  const [transferNotes, setTransferNotes] = useState('');
  const [submittingTransfer, setSubmittingTransfer] = useState(false);

  useEffect(() => {
    if (locations.length > 0 && !handoverLocationId) {
      setHandoverLocationId(locations[0].location_id);
      setTransferLocationId(locations[0].location_id);
    }
  }, [locations]);

  useEffect(() => {
    loadAllAdminData();
  }, [currentUser.user_id, currentUser.role]);

  const loadAllAdminData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [dashRes, claimsRes, custodyRes, invRes, usersRes] = await Promise.all([
        api.get('/dashboard/admin'),
        api.get('/admin/claims'),
        api.get('/admin/custody'),
        api.get('/admin/found-items'),
        currentUser.role === 'ADMIN' ? api.get('/users') : Promise.resolve({ data: { success: true, data: [] } }),
      ]);

      if (dashRes.data.success) {
        setDashboardData(dashRes.data.data);
      }
      if (claimsRes.data.success) {
        setClaims(claimsRes.data.data || []);
      }
      if (custodyRes.data.success) {
        setCustodyLogs(custodyRes.data.data || []);
      }
      if (invRes.data.success) {
        setFoundInventory(invRes.data.data || []);
      }
      if (usersRes.data.success) {
        setUsersList(usersRes.data.data || []);
      }
    } catch (err: any) {
      if (err.response?.status === 401) {
        setLoadError('Your session has expired. Please sign in again with an Admin or Staff account.');
      } else {
        setLoadError(err.response?.data?.error || 'Failed to load administrative records from database.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenClaimReview = async (claim: Claim) => {
    setSelectedClaim(claim);
    setDecisionNotes(claim.decision_notes || '');
    setVerificationData([]);
    try {
      const res = await api.get(`/admin/claims/${claim.claim_id}/verification`);
      if (res.data.success) {
        setVerificationData(res.data.data || []);
      }
    } catch (err: any) {
      setActionMsg({
        text: err.response?.data?.error || 'Failed to load verification answers.',
        type: 'error',
      });
    }
  };

  const handleVerifyAnswer = async (responseId: number, status: 'CORRECT' | 'INCORRECT') => {
    try {
      await api.patch(`/admin/responses/${responseId}`, { status });
      setVerificationData((prev) =>
        prev.map((r) => (r.response_id === responseId ? { ...r, verification_status: status } : r))
      );
      setActionMsg({ text: `Answer marked as ${status}.`, type: 'success' });
    } catch (err: any) {
      setActionMsg({ text: err.response?.data?.error || 'Verification action failed.', type: 'error' });
    }
  };

  // Execute Transaction 1: Claim Approval / Rejection
  const handleExecuteClaimReview = async (action: 'APPROVE' | 'REJECT' | 'UNDER_REVIEW') => {
    if (!selectedClaim) return;
    setSubmittingDecision(true);
    setActionMsg(null);
    try {
      const res = await api.patch(`/admin/claims/${selectedClaim.claim_id}/review`, {
        action,
        decisionNotes,
      });

      if (res.data.success) {
        setActionMsg({ text: res.data.message, type: 'success' });
        setSelectedClaim(null);
        await loadAllAdminData();
        onDataMutated?.();
      }
    } catch (err: any) {
      setActionMsg({
        text: `Transaction Failed: ${err.response?.data?.error || err.message}`,
        type: 'error',
      });
    } finally {
      setSubmittingDecision(false);
    }
  };

  // Execute Transaction 2: Item Handover
  const handleExecuteHandover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverClaim) return;
    setSubmittingHandover(true);
    setActionMsg(null);
    try {
      const res = await api.post(`/admin/claims/${handoverClaim.claim_id}/handover`, {
        handoverLocationId,
        notes: handoverNotes,
      });

      if (res.data.success) {
        setActionMsg({ text: res.data.message, type: 'success' });
        setHandoverClaim(null);
        setHandoverNotes('');
        await loadAllAdminData();
        onDataMutated?.();
      }
    } catch (err: any) {
      setActionMsg({
        text: `Transaction Failed: ${err.response?.data?.error || err.message}`,
        type: 'error',
      });
    } finally {
      setSubmittingHandover(false);
    }
  };

  // Execute Transaction 3: Custody Transfer
  const openCustodyTransferModal = (itemId?: number) => {
    const eligibleItems = foundInventory.filter((i) => i.status !== 'RETURNED' && i.status !== 'ARCHIVED');
    setTransferItemId(itemId || eligibleItems[0]?.found_item_id || 0);
    setTransferLocationId(locations[0]?.location_id || 1);
    setTransferAction('TRANSFERRED');
    setTransferNotes('');
    setTransferModalOpen(true);
  };

  const handleExecuteCustodyTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferItemId) return;
    setSubmittingTransfer(true);
    setActionMsg(null);
    try {
      const res = await api.post(`/found-items/${transferItemId}/custody`, {
        toLocationId: transferLocationId,
        action: transferAction,
        notes: transferNotes.trim() || 'Physical custody transferred to campus storage desk.',
      });

      if (res.data.success) {
        setActionMsg({ text: res.data.message, type: 'success' });
        setTransferModalOpen(false);
        setTransferNotes('');
        await loadAllAdminData();
        onDataMutated?.();
      }
    } catch (err: any) {
      setActionMsg({
        text: `Custody Transfer Failed: ${err.response?.data?.error || err.message}`,
        type: 'error',
      });
    } finally {
      setSubmittingTransfer(false);
    }
  };

  const handleUpdateItemStatus = async (foundItemId: number, status: 'AVAILABLE' | 'ARCHIVED') => {
    try {
      const res = await api.patch(`/found-items/${foundItemId}/status`, { status });
      if (res.data.success) {
        setActionMsg({ text: res.data.message, type: 'success' });
        await loadAllAdminData();
        onDataMutated?.();
      }
    } catch (err: any) {
      setActionMsg({
        text: err.response?.data?.error || 'Failed to update item status.',
        type: 'error',
      });
    }
  };

  const handleToggleUserStatus = async (userId: number, currentStatus: string) => {
    const newStatus = currentStatus === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    try {
      await api.put(`/users/${userId}/status`, { status: newStatus });
      setUsersList((prev) =>
        prev.map((u) => (u.user_id === userId ? { ...u, account_status: newStatus } : u))
      );
      setActionMsg({ text: `User account #${userId} marked as ${newStatus}.`, type: 'success' });
    } catch (err: any) {
      setActionMsg({
        text: err.response?.data?.error || 'Failed to update user status.',
        type: 'error',
      });
    }
  };

  const kpis = dashboardData?.kpis || {};
  const categoryData = dashboardData?.categoryBreakdown || [];
  const locationData = dashboardData?.locationBreakdown || [];
  const monthlyData = dashboardData?.monthlyTrends || [];
  const claimsStatusData = dashboardData?.claimsByStatus || [];
  const activeCustodyItems = foundInventory.filter((i) => i.status !== 'RETURNED' && i.status !== 'ARCHIVED');

  return (
    <div className="space-y-6 py-6">
      {/* Title & Engine Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-slate-900 text-white rounded-2xl shadow-lg border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-400" />
            <h1 className="text-xl font-bold tracking-tight">Campus Administrative Console</h1>
          </div>
          <p className="text-xs text-slate-300 mt-1">
            Logged in as <strong>{currentUser.full_name}</strong> ({currentUser.role}) · Ownership verification, claim approvals, custody audits, and handovers.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">DBMS Engine</span>
            <span className="text-xs font-mono text-emerald-400 font-semibold">{dashboardData?.databaseEngine || 'MySQL 8.0 / SQLite'}</span>
          </div>
          <button
            onClick={loadAllAdminData}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors"
            title="Refresh database records"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loadError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium rounded-xl flex items-center justify-between">
          <span>{loadError}</span>
          <button
            onClick={loadAllAdminData}
            className="px-3 py-1 bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold rounded-md whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {actionMsg && (
        <div
          className={`p-4 border text-xs font-medium rounded-xl flex items-center justify-between ${
            actionMsg.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button onClick={() => setActionMsg(null)} className="font-bold px-1">
            ✕
          </button>
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('overview')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'overview'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Analytics & SQL Aggregates
        </button>
        <button
          onClick={() => setActiveTab('claims')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
            activeTab === 'claims'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Claim Verification</span>
          <span className="px-1.5 py-0.5 text-[10px] bg-indigo-100 text-indigo-800 rounded font-mono font-bold tabular-nums">
            {claims.filter((c) => c.claim_status === 'PENDING' || c.claim_status === 'UNDER_REVIEW').length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('handover')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
            activeTab === 'handover'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>Pending Handovers</span>
          <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-800 rounded font-mono font-bold tabular-nums">
            {claims.filter((c) => c.claim_status === 'APPROVED' && !c.handover_id).length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab('inventory')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'inventory'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Found Inventory ({foundInventory.length})
        </button>
        <button
          onClick={() => setActiveTab('custody')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'custody'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Custody Audit ({custodyLogs.length})
        </button>
        {currentUser.role === 'ADMIN' && (
          <button
            onClick={() => setActiveTab('users')}
            className={`pb-3 px-3 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'users'
                ? 'border-indigo-600 text-indigo-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            User Accounts ({usersList.length})
          </button>
        )}
      </div>

      {/* LOADING SKELETON */}
      {loading && !dashboardData ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <div key={n} className="h-20 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-80 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            <div className="h-80 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          </div>
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW & SQL ANALYTICS */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* KPI Strip (8 Real SQL Aggregates) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Campus Users</span>
                  <div className="text-xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{kpis.total_users || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Lost Reports</span>
                  <div className="text-xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{kpis.total_lost_reports || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Found Items</span>
                  <div className="text-xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{kpis.total_found_items || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Available / Unclaimed</span>
                  <div className="text-xl font-bold text-slate-700 mt-1 font-mono tabular-nums">{kpis.unclaimed_items || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Pending Claims</span>
                  <div className="text-xl font-bold text-amber-600 mt-1 font-mono tabular-nums">{kpis.pending_claims || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Approved Claims</span>
                  <div className="text-xl font-bold text-indigo-600 mt-1 font-mono tabular-nums">{kpis.approved_claims || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Rejected Claims</span>
                  <div className="text-xl font-bold text-rose-600 mt-1 font-mono tabular-nums">{kpis.rejected_claims || 0}</div>
                </div>
                <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <span className="text-[11px] text-slate-500 font-medium">Recovered Handovers</span>
                  <div className="text-xl font-bold text-emerald-600 mt-1 font-mono tabular-nums">{kpis.recovered_items || 0}</div>
                </div>
              </div>

              {/* Charts Row 1 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Category Breakdown */}
                <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Reports by Category (SQL GROUP BY)</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Distribution of lost vs. discovered property across categories</p>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryData} margin={{ top: 10, right: 16, left: -16, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="category_name"
                          angle={-28}
                          textAnchor="end"
                          height={68}
                          tick={{ fontSize: 10, fill: '#475569' }}
                          interval={0}
                          tickFormatter={(val: string) => (val.length > 16 ? `${val.slice(0, 15)}…` : val)}
                        />
                        <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="lost_count" name="Lost Reports" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="found_count" name="Found Items" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Campus Location Hotspots */}
                <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Campus Location Activity Hotspots</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">Buildings with highest recorded loss and discovery incidents</p>
                  </div>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={locationData} layout="vertical" margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                        <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                        <YAxis
                          dataKey="building_name"
                          type="category"
                          tick={{ fontSize: 10, fill: '#475569' }}
                          width={125}
                          tickFormatter={(val: string) => (val.length > 20 ? `${val.slice(0, 19)}…` : val)}
                        />
                        <Tooltip />
                        <Bar dataKey="found_count" name="Discovered Items" fill="#06b6d4" radius={[0, 4, 4, 0]} />
                        <Bar dataKey="returned_count" name="Returned Items" fill="#10b981" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Charts Row 2: Monthly Lost vs Found Trends & Claims Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Monthly Lost vs. Found Trends</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">SQL time-series aggregation by reporting month</p>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyData} margin={{ top: 10, right: 16, left: -16, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="report_month" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="lost_count" name="Lost Reports" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="found_count" name="Found Items" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="recovered_count" name="Handovers" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Claims Resolution Breakdown</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">SQL GROUP BY `claims.status` across all ownership submissions</p>
                  </div>
                  <div className="space-y-3 pt-2">
                    {claimsStatusData.map((row: any) => {
                      const totalClaimsCount = claimsStatusData.reduce((acc: number, r: any) => acc + Number(r.count || 0), 0);
                      const pct = totalClaimsCount > 0 ? Math.round((Number(row.count) / totalClaimsCount) * 100) : 0;
                      const barColor =
                        row.status === 'APPROVED'
                          ? 'bg-emerald-500'
                          : row.status === 'REJECTED' || row.status === 'WITHDRAWN'
                          ? 'bg-rose-500'
                          : row.status === 'UNDER_REVIEW'
                          ? 'bg-indigo-500'
                          : 'bg-amber-500';
                      return (
                        <div key={row.status} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 font-mono">{row.status}</span>
                            <span className="font-mono text-slate-600 tabular-nums">{row.count} ({pct}%)</span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full ${barColor} rounded-full`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CLAIMS REVIEW & APPROVAL (TRANSACTION 1) */}
          {activeTab === 'claims' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Student Ownership Claims</h3>
                    <p className="text-[11px] text-slate-500">
                      Review submitted proof, check private verification answers, and approve/reject claims using atomic row-locking transactions.
                    </p>
                  </div>
                </div>

                {claims.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">No ownership claims recorded yet.</div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/60 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Claim ID</th>
                        <th className="p-3">Item Claimed</th>
                        <th className="p-3">Claimant Details</th>
                        <th className="p-3">Verification Evidence</th>
                        <th className="p-3">Status</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {claims.map((c) => (
                        <tr key={c.claim_id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{c.claim_id}</td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => onOpenItemDetail(c.found_item_id)}
                              className="font-semibold text-slate-900 hover:text-indigo-600 text-left"
                            >
                              {c.item_title}
                            </button>
                            <div className="text-[11px] text-slate-500">{c.category_name} · {c.building_name}</div>
                          </td>
                          <td className="p-3">
                            <div className="font-medium text-slate-800">{c.claimant_name}</div>
                            <div className="text-[11px] text-slate-500 font-mono">{c.claimant_email}</div>
                            <div className="text-[11px] text-slate-400">{c.registration_number || 'Student'}</div>
                          </td>
                          <td className="p-3">
                            <p className="line-clamp-2 max-w-xs text-slate-600">{c.claim_description}</p>
                            <div className="text-[11px] text-indigo-600 mt-1 font-medium font-mono tabular-nums">
                              {c.response_count || 0} answer(s) submitted ({c.correct_response_count || 0} verified correct)
                            </div>
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 font-semibold rounded text-[11px] ${
                                c.claim_status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : c.claim_status === 'REJECTED' || c.claim_status === 'WITHDRAWN'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {c.claim_status}
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            <button
                              onClick={() => handleOpenClaimReview(c)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-colors whitespace-nowrap"
                            >
                              Review Proof
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PENDING HANDOVERS (TRANSACTION 2) */}
          {activeTab === 'handover' && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900">
                <strong>Handover Requirements (DBMS Transaction 2):</strong> Only APPROVED claims on RESERVED items can proceed to physical handover. Executing handover permanently updates item status to RETURNED, logs the final custody record, and marks any linked lost report as RESOLVED in a single ACID transaction.
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/60 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Claim ID</th>
                      <th className="p-3">Item to Return</th>
                      <th className="p-3">Approved Receiver</th>
                      <th className="p-3">Approved Date</th>
                      <th className="p-3">Handover Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {claims.filter((c) => c.claim_status === 'APPROVED').length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-xs text-slate-500">
                          No approved claims currently awaiting handover.
                        </td>
                      </tr>
                    ) : (
                      claims
                        .filter((c) => c.claim_status === 'APPROVED')
                        .map((c) => (
                          <tr key={c.claim_id} className="hover:bg-slate-50">
                            <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{c.claim_id}</td>
                            <td className="p-3 font-semibold text-slate-900">{c.item_title}</td>
                            <td className="p-3">
                              <div className="font-semibold text-slate-800">{c.claimant_name}</div>
                              <div className="text-[11px] text-slate-500">{c.claimant_email} · {c.claimant_phone || 'N/A'}</div>
                            </td>
                            <td className="p-3 text-slate-500 font-mono tabular-nums">
                              {c.reviewed_at ? new Date(c.reviewed_at).toLocaleDateString() : 'N/A'}
                            </td>
                            <td className="p-3">
                              {c.handover_id ? (
                                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[11px]">
                                  Handover Executed #{c.handover_id}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded font-semibold text-[11px]">
                                  Ready for Physical Pickup
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              {!c.handover_id && (
                                <button
                                  onClick={() => setHandoverClaim(c)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs transition-colors whitespace-nowrap"
                                >
                                  Execute Handover
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: FOUND INVENTORY & MODERATION */}
          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Found Property Inventory & Storage</h3>
                    <p className="text-[11px] text-slate-500">
                      Approve pending intake reports, relocate items between storage desks (Transaction 3), or archive unclaimed property.
                    </p>
                  </div>
                  <button
                    onClick={() => openCustodyTransferModal()}
                    disabled={activeCustodyItems.length === 0}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Transfer Custody</span>
                  </button>
                </div>

                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/60 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">ID</th>
                      <th className="p-3">Item Title</th>
                      <th className="p-3">Current Storage</th>
                      <th className="p-3">Custodian</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {foundInventory.map((item) => (
                      <tr key={item.found_item_id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{item.found_item_id}</td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={() => onOpenItemDetail(item.found_item_id)}
                            className="font-semibold text-slate-900 hover:text-indigo-600 text-left"
                          >
                            {item.item_title}
                          </button>
                          <div className="text-[11px] text-slate-500">{item.category_name} · Found at {item.found_building_name}</div>
                        </td>
                        <td className="p-3 text-slate-600">
                          {item.storage_building_name ? `${item.storage_building_name} (${item.storage_area_name || 'Desk'})` : 'Returned / Released'}
                        </td>
                        <td className="p-3 text-slate-700">{item.custodian_name || item.finder_name}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 font-semibold rounded text-[11px] ${
                              item.status === 'AVAILABLE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'RESERVED'
                                ? 'bg-amber-100 text-amber-800'
                                : item.status === 'PENDING_REVIEW'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.status === 'PENDING_REVIEW' && (
                              <button
                                onClick={() => handleUpdateItemStatus(item.found_item_id, 'AVAILABLE')}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded whitespace-nowrap"
                              >
                                Approve Intake
                              </button>
                            )}
                            {item.status !== 'RETURNED' && item.status !== 'ARCHIVED' && (
                              <button
                                onClick={() => openCustodyTransferModal(item.found_item_id)}
                                className="px-2.5 py-1 text-[11px] font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded whitespace-nowrap"
                              >
                                Transfer Storage
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: PHYSICAL CUSTODY AUDIT HISTORY (TRANSACTION 3) */}
          {activeTab === 'custody' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Immutable Chain of Custody Audit Log</h3>
                    <p className="text-[11px] text-slate-500">
                      Table: `custody_records`. Tracks every discovery, deposit, storage relocation, and handover in campus history.
                    </p>
                  </div>
                  <button
                    onClick={() => openCustodyTransferModal()}
                    disabled={activeCustodyItems.length === 0}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Log Custody Transfer (Transaction 3)</span>
                  </button>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/60 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Log ID</th>
                      <th className="p-3">Item Title</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">From Custodian → To Custodian</th>
                      <th className="p-3">Location</th>
                      <th className="p-3">Staff Recorder</th>
                      <th className="p-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {custodyLogs.map((log) => (
                      <tr key={log.custody_id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{log.custody_id}</td>
                        <td className="p-3 font-semibold text-slate-900">{log.item_title}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 font-semibold rounded text-[11px] ${
                              log.action === 'HANDED_OVER'
                                ? 'bg-emerald-100 text-emerald-800'
                                : log.action === 'TRANSFERRED'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700">
                          {log.from_user_name || 'Discovered'} → <strong className="text-slate-900">{log.to_user_name || 'Storage Desk'}</strong>
                        </td>
                        <td className="p-3 text-slate-600">{log.building_name} ({log.area_name})</td>
                        <td className="p-3 font-medium text-slate-700">{log.recorded_by_name}</td>
                        <td className="p-3 font-mono text-slate-400 tabular-nums">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: USER MANAGEMENT */}
          {activeTab === 'users' && currentUser.role === 'ADMIN' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                <div className="p-4 bg-slate-50 border-b border-slate-200">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">Campus User Registry</h3>
                  <p className="text-[11px] text-slate-500">
                    Manage registered students, staff, and account access statuses.
                  </p>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/60 text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="p-3">User ID</th>
                      <th className="p-3">Full Name & Email</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Department / Reg No.</th>
                      <th className="p-3">Activity (L/F/C)</th>
                      <th className="p-3">Account Status</th>
                      <th className="p-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u.user_id} className="hover:bg-slate-50">
                        <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{u.user_id}</td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-900">{u.full_name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{u.campus_email}</div>
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-800 rounded font-semibold text-[11px]">
                            {u.role}
                          </span>
                        </td>
                        <td className="p-3 text-slate-600">
                          {u.department || 'Campus Community'} {u.registration_number && `· ${u.registration_number}`}
                        </td>
                        <td className="p-3 font-mono text-slate-600 tabular-nums">
                          {u.lost_count} lost · {u.found_count} found · {u.claims_count} claims
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                              u.account_status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {u.account_status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          {u.user_id !== currentUser.user_id && (
                            <button
                              onClick={() => handleToggleUserStatus(u.user_id, u.account_status)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                                u.account_status === 'ACTIVE'
                                  ? 'text-rose-700 bg-rose-50 hover:bg-rose-100'
                                  : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                              }`}
                            >
                              {u.account_status === 'ACTIVE' ? 'Block Account' : 'Unblock'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL 1: CLAIM VERIFICATION & APPROVAL (TRANSACTION 1 DIALOG) */}
      {selectedClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Review Claim #{selectedClaim.claim_id}: {selectedClaim.item_title}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Claimant: {selectedClaim.claimant_name} ({selectedClaim.claimant_email})
                </p>
              </div>
              <button onClick={() => setSelectedClaim(null)} className="text-slate-400 hover:text-slate-600 font-bold p-1">
                ✕
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div>
                <h4 className="font-bold text-slate-700 mb-1">Claimant's Written Explanation:</h4>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 leading-relaxed">
                  {selectedClaim.claim_description}
                </div>
              </div>

              {/* Verification Answers */}
              <div className="space-y-3">
                <h4 className="font-bold text-slate-700">Verification Challenge Responses:</h4>
                {verificationData.length === 0 ? (
                  <p className="text-slate-400 italic">No specific verification questions were configured for this item.</p>
                ) : (
                  verificationData.map((item) => (
                    <div key={item.response_id} className="p-3.5 border border-slate-200 rounded-xl space-y-2 bg-white">
                      <div className="text-slate-900 font-medium">{item.question_text}</div>
                      <div className="p-2 bg-indigo-50/50 border border-indigo-100 rounded text-indigo-900 font-mono">
                        <strong>Student Answer:</strong> {item.response_text}
                      </div>
                      <div className="p-2 bg-emerald-50/50 border border-emerald-100 rounded text-emerald-900 font-mono text-[11px]">
                        <strong>Expected Answer (AES-256-GCM Decrypted):</strong> {item.expected_answer}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500">
                          Verification Status: <strong className="text-slate-800">{item.verification_status}</strong>
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleVerifyAnswer(item.response_id, 'CORRECT')}
                            className="px-2.5 py-1 bg-emerald-100 text-emerald-800 hover:bg-emerald-200 rounded text-[11px] font-semibold"
                          >
                            Mark Correct
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyAnswer(item.response_id, 'INCORRECT')}
                            className="px-2.5 py-1 bg-rose-100 text-rose-800 hover:bg-rose-200 rounded text-[11px] font-semibold"
                          >
                            Mark Incorrect
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Decision Notes */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Administrative Decision Notes</label>
                <textarea
                  rows={2}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Record rationale for approval or rejection in database..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {currentUser.role !== 'ADMIN' && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900">
                  Final claim approval or rejection requires an <strong>ADMIN</strong> account. As Staff, you can mark verification answers above and execute handovers for approved claims.
                </div>
              )}

              {/* Transaction 1 Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSelectedClaim(null)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium"
                >
                  Cancel
                </button>
                {currentUser.role === 'ADMIN' && (
                  <>
                    <button
                      type="button"
                      disabled={submittingDecision}
                      onClick={() => handleExecuteClaimReview('REJECT')}
                      className="px-4 py-2 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg font-semibold border border-rose-200 disabled:opacity-50"
                    >
                      Reject Claim
                    </button>
                    <button
                      type="button"
                      disabled={submittingDecision}
                      onClick={() => handleExecuteClaimReview('APPROVE')}
                      className="px-5 py-2 text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg font-semibold shadow-sm disabled:opacity-50"
                    >
                      {submittingDecision ? 'Executing Transaction 1...' : 'Approve Claim (Lock & Reserve Item)'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: EXECUTE HANDOVER (TRANSACTION 2 DIALOG) */}
      {handoverClaim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50">
              <div>
                <h2 className="text-sm font-bold text-emerald-950">
                  Execute Verified Item Handover (Transaction 2)
                </h2>
                <p className="text-[11px] text-emerald-800">
                  Transfer item to approved owner {handoverClaim.claimant_name}
                </p>
              </div>
              <button onClick={() => setHandoverClaim(null)} className="text-slate-400 hover:text-slate-600 font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteHandover} className="p-6 space-y-4 text-xs">
              <div>
                <span className="text-slate-500">Property to Hand Over:</span>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{handoverClaim.item_title}</div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Handover Campus Location Desk</label>
                <select
                  value={handoverLocationId}
                  onChange={(e) => setHandoverLocationId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {locations.map((loc) => (
                    <option key={loc.location_id} value={loc.location_id}>
                      {loc.building_name} · {loc.area_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Verification Receipt Notes</label>
                <textarea
                  rows={2}
                  value={handoverNotes}
                  onChange={(e) => setHandoverNotes(e.target.value)}
                  placeholder="e.g. Student presented physical ID card STU-2023-CS-041; item unlocked in presence of officer."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 space-y-1">
                <div className="font-semibold text-slate-800">SQL Transaction Operations:</div>
                <div>1. Inserts permanent receipt into `handover_records`.</div>
                <div>2. Inserts 'HANDED_OVER' into `custody_records`.</div>
                <div>3. Updates `found_items.status` to 'RETURNED'.</div>
                <div>4. Resolves any linked `lost_reports`.</div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setHandoverClaim(null)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingHandover}
                  className="px-5 py-2 text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg font-semibold shadow-sm disabled:opacity-50"
                >
                  {submittingHandover ? 'Executing Transaction...' : 'Confirm & Commit Handover'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CUSTODY TRANSFER (TRANSACTION 3 DIALOG) */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50">
              <div>
                <h2 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-indigo-600" />
                  <span>Log Physical Custody Transfer (Transaction 3)</span>
                </h2>
                <p className="text-[11px] text-indigo-800">
                  Atomically update storage desk location and append an immutable audit row
                </p>
              </div>
              <button onClick={() => setTransferModalOpen(false)} className="text-slate-400 hover:text-slate-600 font-bold p-1">
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteCustodyTransfer} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Found Item</label>
                <select
                  required
                  value={transferItemId}
                  onChange={(e) => setTransferItemId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {activeCustodyItems.map((item) => (
                    <option key={item.found_item_id} value={item.found_item_id}>
                      #{item.found_item_id} · {item.item_title} ({item.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custody Action</label>
                  <select
                    value={transferAction}
                    onChange={(e) => setTransferAction(e.target.value as 'DEPOSITED' | 'TRANSFERRED')}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="TRANSFERRED">TRANSFERRED (Between Desks)</option>
                    <option value="DEPOSITED">DEPOSITED (Central Vault)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Destination Storage Location</label>
                  <select
                    required
                    value={transferLocationId}
                    onChange={(e) => setTransferLocationId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {locations.map((loc) => (
                      <option key={loc.location_id} value={loc.location_id}>
                        {loc.building_name} · {loc.area_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Custody Transfer Notes</label>
                <textarea
                  rows={2}
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="e.g. Sealed in evidence locker B-04 at Security Desk."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTransfer || !transferItemId}
                  className="px-5 py-2 text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg font-semibold shadow-sm disabled:opacity-50"
                >
                  {submittingTransfer ? 'Committing Custody Log...' : 'Commit Custody Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
