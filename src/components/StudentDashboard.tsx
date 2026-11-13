import React, { useState, useEffect } from 'react';
import { Sparkles, CheckCircle2, Clock, ArrowRight, PackageCheck, UserCog } from 'lucide-react';
import { api, User as AuthUser, Claim, LostReport, FoundItem } from '../api';

interface StudentDashboardProps {
  currentUser: AuthUser;
  onNavigate: (tab: string) => void;
  onInspectItem: (itemId: number) => void;
  onUserUpdated?: (user: AuthUser) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  currentUser,
  onNavigate,
  onInspectItem,
  onUserUpdated,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'matches' | 'claims' | 'reports' | 'found' | 'profile'>('matches');
  const [stats, setStats] = useState<any>({});
  const [matches, setMatches] = useState<any[]>([]);
  const [myClaims, setMyClaims] = useState<Claim[]>([]);
  const [myReports, setMyReports] = useState<LostReport[]>([]);
  const [myFoundItems, setMyFoundItems] = useState<FoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Profile form state
  const [fullName, setFullName] = useState(currentUser.full_name || '');
  const [department, setDepartment] = useState(currentUser.department || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setFullName(currentUser.full_name || '');
    setDepartment(currentUser.department || '');
    setPhone(currentUser.phone || '');
  }, [currentUser]);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [dashRes, claimsRes, reportsRes, foundRes] = await Promise.all([
        api.get('/dashboard/student'),
        api.get('/claims/my'),
        api.get('/users/me/lost-reports'),
        api.get('/users/me/found-items'),
      ]);

      if (dashRes.data.success) {
        setStats(dashRes.data.data.stats || {});
        setMatches(dashRes.data.data.suggestedMatches || []);
      }
      if (claimsRes.data.success) {
        setMyClaims(claimsRes.data.data || []);
      }
      if (reportsRes.data.success) {
        setMyReports(reportsRes.data.data || []);
      }
      if (foundRes.data.success) {
        setMyFoundItems(foundRes.data.data || []);
      }
    } catch (err) {
      console.error('Failed to load student dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDismissMatch = async (matchId: number) => {
    try {
      await api.patch(`/matches/${matchId}/status`, { status: 'DISMISSED' });
      setMatches((prev) => prev.filter((m) => m.match_id !== matchId));
      setBannerMsg({ text: 'Match suggestion dismissed.', type: 'success' });
    } catch (err: any) {
      setBannerMsg({ text: err.response?.data?.error || 'Could not dismiss match.', type: 'error' });
    }
  };

  const handleAcceptMatchAndInspect = async (matchId: number, foundItemId: number) => {
    try {
      await api.patch(`/matches/${matchId}/status`, { status: 'ACCEPTED' });
    } catch {}
    onInspectItem(foundItemId);
  };

  const handleWithdrawClaim = async (claimId: number) => {
    try {
      const res = await api.patch(`/claims/${claimId}/withdraw`);
      if (res.data.success) {
        setBannerMsg({ text: 'Ownership claim withdrawn.', type: 'success' });
        await loadDashboardData();
      }
    } catch (err: any) {
      setBannerMsg({ text: err.response?.data?.error || 'Failed to withdraw claim.', type: 'error' });
    }
  };

  const handleCancelLostReport = async (reportId: number) => {
    try {
      const res = await api.patch(`/lost-reports/${reportId}/cancel`);
      if (res.data.success) {
        setBannerMsg({ text: `Lost report #${reportId} cancelled.`, type: 'success' });
        await loadDashboardData();
      }
    } catch (err: any) {
      setBannerMsg({ text: err.response?.data?.error || 'Failed to cancel lost report.', type: 'error' });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setBannerMsg(null);
    try {
      const res = await api.put('/users/profile', {
        fullName,
        department,
        phone,
      });
      if (res.data.success && res.data.user) {
        onUserUpdated?.(res.data.user);
        setBannerMsg({ text: 'Profile updated successfully in campus directory.', type: 'success' });
      }
    } catch (err: any) {
      setBannerMsg({ text: err.response?.data?.error || 'Failed to update profile.', type: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6 py-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-2xl shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Student Portal: {currentUser.full_name}</h1>
            <span className="text-xs font-medium text-indigo-600">
              · {currentUser.department || 'Student'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Registration: <span className="font-mono">{currentUser.registration_number || 'N/A'}</span> · Track your loss reports, match suggestions, found intake, and ownership claims.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onNavigate('report-found')}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Report Found Item
          </button>
          <button
            onClick={() => onNavigate('report-lost')}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs whitespace-nowrap shrink-0"
          >
            Report Lost Item
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
            bannerMsg.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button onClick={() => setBannerMsg(null)} className="font-bold px-1">
            ✕
          </button>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <span className="text-xs text-slate-500 font-medium">My Lost Reports</span>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{stats.my_lost_count || 0}</div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <span className="text-xs text-slate-500 font-medium">Items I Found & Logged</span>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">{stats.my_found_count || 0}</div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <span className="text-xs text-slate-500 font-medium">Claims Submitted</span>
          <div className="text-2xl font-bold text-indigo-600 mt-1 font-mono tabular-nums">{stats.my_claims_count || 0}</div>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
          <span className="text-xs text-slate-500 font-medium">Items Successfully Recovered</span>
          <div className="text-2xl font-bold text-emerald-600 mt-1 font-mono tabular-nums">{stats.my_recovered_count || 0}</div>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto">
        <button
          onClick={() => setActiveSubTab('matches')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSubTab === 'matches'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Match Suggestions ({matches.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('claims')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSubTab === 'claims'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>My Ownership Claims ({myClaims.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('reports')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSubTab === 'reports'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>My Lost Reports ({myReports.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('found')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSubTab === 'found'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <PackageCheck className="w-3.5 h-3.5" />
          <span>My Found Reports ({myFoundItems.length})</span>
        </button>
        <button
          onClick={() => setActiveSubTab('profile')}
          className={`pb-3 px-3 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeSubTab === 'profile'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <UserCog className="w-3.5 h-3.5" />
          <span>My Profile</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Tab 1: Suggested Matches */}
          {activeSubTab === 'matches' && (
            <div className="space-y-4">
              {matches.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-xl">
                  <Sparkles className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
                  <h3 className="text-sm font-semibold text-slate-800">No active match suggestions</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    The deterministic matching algorithm automatically scans incoming found items and alerts you when a matching category and building is identified.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {matches.map((m) => (
                    <div key={m.match_id} className="p-5 bg-white border border-indigo-100 rounded-xl shadow-2xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">{m.category_name}</span>
                        <span className="text-xs font-mono font-bold text-indigo-700 tabular-nums">
                          Match Score: {m.match_score}%
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs text-slate-500">
                          Your lost report: <strong className="text-slate-800">{m.lost_item_title}</strong>
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          Potential Match: {m.found_item_title}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100 leading-relaxed">
                        <strong>Match Reasoning:</strong> {m.match_reason}
                      </p>

                      <div className="pt-2 flex items-center justify-between text-xs text-slate-500">
                        <span>Found at {m.building_name}</span>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleDismissMatch(m.match_id)}
                            className="text-xs text-slate-400 hover:text-rose-600 transition-colors whitespace-nowrap shrink-0"
                          >
                            Dismiss
                          </button>
                          <button
                            onClick={() => handleAcceptMatchAndInspect(m.match_id, m.found_item_id)}
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <span>Inspect & Claim</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: My Claims */}
          {activeSubTab === 'claims' && (
            <div className="space-y-4">
              {myClaims.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-xs text-slate-500">
                  You haven't submitted any ownership claims yet. Browse found items to submit proof of ownership.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Claim ID</th>
                        <th className="p-3">Found Item</th>
                        <th className="p-3">Category / Location</th>
                        <th className="p-3">Claim Status</th>
                        <th className="p-3">Admin Notes / Handover</th>
                        <th className="p-3">Submitted</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myClaims.map((c) => {
                        const dateStr = c.submitted_at || c.created_at;
                        return (
                          <tr key={c.claim_id} className="hover:bg-slate-50">
                            <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{c.claim_id}</td>
                            <td className="p-3 font-semibold text-slate-900">{c.item_title}</td>
                            <td className="p-3 text-slate-600">
                              {c.category_name} · {c.building_name}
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
                            <td className="p-3 text-slate-600">
                              {c.handover_id ? (
                                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Handover Completed #{c.handover_id}</span>
                                </span>
                              ) : (
                                c.decision_notes || 'Pending administrative verification.'
                              )}
                            </td>
                            <td className="p-3 text-slate-400 font-mono tabular-nums">
                              {dateStr ? new Date(dateStr).toLocaleDateString() : 'N/A'}
                            </td>
                            <td className="p-3 text-right">
                              {(c.claim_status === 'PENDING' || c.claim_status === 'UNDER_REVIEW') && (
                                <button
                                  onClick={() => handleWithdrawClaim(c.claim_id)}
                                  className="px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded transition-colors whitespace-nowrap shrink-0"
                                >
                                  Withdraw
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: My Lost Reports */}
          {activeSubTab === 'reports' && (
            <div className="space-y-4">
              {myReports.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-xs text-slate-500">
                  You have no lost item reports on file.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Report ID</th>
                        <th className="p-3">Item Title</th>
                        <th className="p-3">Category / Lost At</th>
                        <th className="p-3">Date Lost</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Potential Matches</th>
                        <th className="p-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myReports.map((r) => (
                        <tr key={r.lost_report_id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{r.lost_report_id}</td>
                          <td className="p-3 font-semibold text-slate-900">{r.item_title}</td>
                          <td className="p-3 text-slate-600">
                            {r.category_name} · {r.building_name}
                          </td>
                          <td className="p-3 font-mono text-slate-500 tabular-nums">
                            {new Date(r.lost_datetime).toLocaleDateString()}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                r.status === 'RESOLVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'CANCELLED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : r.status === 'MATCHED'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="p-3">
                            <span className="text-indigo-600 font-semibold font-mono tabular-nums">
                              {(r as any).match_count || 0} candidate(s)
                            </span>
                          </td>
                          <td className="p-3 text-right">
                            {(r.status === 'OPEN' || r.status === 'MATCHED') && (
                              <button
                                onClick={() => handleCancelLostReport(r.lost_report_id)}
                                className="px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded transition-colors whitespace-nowrap shrink-0"
                              >
                                Cancel Report
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 4: My Found Reports */}
          {activeSubTab === 'found' && (
            <div className="space-y-4">
              {myFoundItems.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-xl text-xs text-slate-500">
                  You haven't reported any discovered campus property yet.
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Found ID</th>
                        <th className="p-3">Item Title</th>
                        <th className="p-3">Category / Discovery Location</th>
                        <th className="p-3">Date Found</th>
                        <th className="p-3">Intake & Custody Status</th>
                        <th className="p-3">Claims</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myFoundItems.map((fi) => (
                        <tr key={fi.found_item_id} className="hover:bg-slate-50">
                          <td className="p-3 font-mono font-medium text-slate-500 tabular-nums">#{fi.found_item_id}</td>
                          <td className="p-3 font-semibold text-slate-900">{fi.item_title}</td>
                          <td className="p-3 text-slate-600">
                            {fi.category_name} · {fi.building_name}
                          </td>
                          <td className="p-3 font-mono text-slate-500 tabular-nums">
                            {new Date(fi.found_datetime).toLocaleDateString()}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                fi.status === 'AVAILABLE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : fi.status === 'PENDING_REVIEW'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : fi.status === 'RESERVED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {fi.status === 'PENDING_REVIEW' ? 'PENDING_REVIEW (Awaiting Desk)' : fi.status}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-slate-600 tabular-nums">
                            {(fi as any).claim_count || 0} claim(s)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Tab 5: My Profile */}
          {activeSubTab === 'profile' && (
            <div className="max-w-xl bg-white border border-slate-200 rounded-xl p-6 shadow-2xs">
              <h2 className="text-sm font-bold text-slate-900">Campus Account Profile</h2>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                Update your contact details so campus security desks can coordinate verified property handovers.
              </p>

              <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Campus Email (Immutable)</label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.campus_email}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Registration Number</label>
                  <input
                    type="text"
                    disabled
                    value={currentUser.registration_number || 'Not Assigned'}
                    className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-lg text-slate-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Academic Department</label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g. Computer Science"
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Contact Phone Number</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1..."
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-2xs transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {savingProfile ? 'Saving Changes...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
};
