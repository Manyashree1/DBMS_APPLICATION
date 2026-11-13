import React, { useState } from 'react';
import { ShieldAlert, Upload } from 'lucide-react';
import { api, Category, CampusLocation } from '../api';

interface ReportFormsProps {
  categories: Category[];
  locations: CampusLocation[];
  onReportCreated: (tab: string, status?: string) => void;
  onOpenLogin: () => void;
  isLoggedIn: boolean;
}

export const ReportLostForm: React.FC<ReportFormsProps> = ({
  categories,
  locations,
  onReportCreated,
  onOpenLogin,
  isLoggedIn,
}) => {
  const [itemTitle, setItemTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [lostDatetime, setLostDatetime] = useState('');
  const [publicDescription, setPublicDescription] = useState('');
  const [privateIdentifyingDetails, setPrivateIdentifyingDetails] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await api.post('/uploads', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.success) {
        setImageUrl(res.data.imageUrl);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Image upload failed (JPEG/PNG/WebP up to 5MB).');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await api.post('/lost-reports', {
        categoryId,
        locationId,
        itemTitle,
        publicDescription,
        privateIdentifyingDetails,
        lostDatetime,
        imageUrl: imageUrl.trim() || undefined,
      });

      if (res.data.success) {
        onReportCreated('dashboard');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit report. Please check fields.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="border-b border-slate-100 pb-5 mb-6">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md mb-2">
            <span>Student Service</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Report a Lost Item</h1>
          <p className="text-xs text-slate-500 mt-1">
            Publish your lost item report. The system will automatically compare your report against all current and incoming found property.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Item Title / Model</label>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g. Dell XPS 13 Ultrabook (Silver)"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Item Category</label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select Category...</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Campus Location Lost</label>
              <select
                required
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select Building / Area...</option>
                {locations.map((loc) => (
                  <option key={loc.location_id} value={loc.location_id}>
                    {loc.building_name} · {loc.area_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Approximate Date & Time Lost</label>
            <input
              type="datetime-local"
              required
              value={lostDatetime}
              onChange={(e) => setLostDatetime(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Public Description</label>
            <textarea
              required
              rows={3}
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
              placeholder="Describe the visible appearance, color, brand, condition..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">This description is visible in campus lost listings.</p>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Private Distinguishing Details (Hidden from Public Catalog)</span>
            </div>
            <textarea
              rows={2}
              value={privateIdentifyingDetails}
              onChange={(e) => setPrivateIdentifyingDetails(e.target.value)}
              placeholder="e.g. Serial number ending in 42, specific stickers, lock screen wallpaper, username..."
              className="w-full px-3 py-2 text-xs bg-white border border-amber-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-amber-800">
              DBMS Normalization & Privacy Rule: These details are strictly restricted to administrators during ownership verification and are never returned in public listings.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">Optional Reference Photo (Upload or URL)</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Or paste /uploads/... path"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {loading ? 'Inserting into Database...' : 'Submit Lost Report'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const ReportFoundForm: React.FC<ReportFormsProps> = ({
  categories,
  locations,
  onReportCreated,
  onOpenLogin,
  isLoggedIn,
}) => {
  const [itemTitle, setItemTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [foundLocationId, setFoundLocationId] = useState('');
  const [storageLocationId, setStorageLocationId] = useState('');
  const [foundDatetime, setFoundDatetime] = useState('');
  const [publicDescription, setPublicDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [q1, setQ1] = useState('');
  const [a1, setA1] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await api.post('/uploads', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data.success) {
        setImageUrl(res.data.imageUrl);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Image upload failed (JPEG/PNG/WebP up to 5MB).');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      onOpenLogin();
      return;
    }

    setLoading(true);
    setError(null);

    const questions = [];
    if (q1.trim() && a1.trim()) {
      questions.push({ questionText: q1.trim(), expectedAnswer: a1.trim() });
    }

    try {
      const res = await api.post('/found-items', {
        categoryId,
        foundLocationId,
        storageLocationId: storageLocationId || foundLocationId,
        itemTitle,
        publicDescription,
        foundDatetime,
        imageUrl: imageUrl.trim() || undefined,
        verificationQuestions: questions,
      });

      if (res.data.success) {
        onReportCreated(res.data.status === 'PENDING_REVIEW' ? 'dashboard' : 'browse', res.data.status);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit found report.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="border-b border-slate-100 pb-5 mb-6">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-md mb-2">
            <span>Good Samaritan & Staff Intake</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Report a Found Item</h1>
          <p className="text-xs text-slate-500 mt-1">
            Register discovered campus property into official custody. You can attach a security verification question to deter fraudulent claims.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Item Title / Object Name</label>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="e.g. Sony Wireless Headphones in Black Case"
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Select Category...</option>
                {categories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.category_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Found Location</label>
              <select
                required
                value={foundLocationId}
                onChange={(e) => setFoundLocationId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Where was it discovered?</option>
                {locations.map((loc) => (
                  <option key={loc.location_id} value={loc.location_id}>
                    {loc.building_name} · {loc.area_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date & Time Found</label>
              <input
                type="datetime-local"
                required
                value={foundDatetime}
                onChange={(e) => setFoundDatetime(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Physical Storage</label>
              <select
                value={storageLocationId}
                onChange={(e) => setStorageLocationId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Same as found location</option>
                {locations.map((loc) => (
                  <option key={loc.location_id} value={loc.location_id}>
                    {loc.building_name} (Locker / Desk)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Public Description</label>
            <textarea
              required
              rows={3}
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
              placeholder="Describe what was found without revealing private passwords, engravings or lock keys..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Private Verification Question */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="text-xs font-semibold text-slate-900">
              Optional Verification Challenge Question
            </div>
            <p className="text-[11px] text-slate-500">
              Set a question only the true owner could answer (e.g., "What color is the inner notebook cover?").
            </p>
            <div className="space-y-2">
              <input
                type="text"
                value={q1}
                onChange={(e) => setQ1(e.target.value)}
                placeholder="Question (e.g. What sticker is on the back?)"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="text"
                value={a1}
                onChange={(e) => setA1(e.target.value)}
                placeholder="Expected Answer (Encrypted with AES-256-GCM in DB)"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">Found Item Photograph (Upload or URL)</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Or paste /uploads/... path"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {loading ? 'Recording in Database...' : 'Register Found Property'}
          </button>
        </form>
      </div>
    </div>
  );
};
