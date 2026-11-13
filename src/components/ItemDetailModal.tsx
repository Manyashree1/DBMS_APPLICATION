import React, { useState, useEffect } from 'react';
import { MapPin, ShieldCheck, CheckCircle2, AlertCircle, HelpCircle } from 'lucide-react';
import { FoundItem, api, User as AuthUser } from '../api';
import { ItemImage } from './ItemImage';

interface ItemDetailModalProps {
  item: FoundItem | null;
  currentUser: AuthUser | null;
  onClose: () => void;
  onOpenLogin: () => void;
  onClaimSubmitted: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  currentUser,
  onClose,
  onOpenLogin,
  onClaimSubmitted,
}) => {
  const [isClaiming, setIsClaiming] = useState(false);
  const [claimDescription, setClaimDescription] = useState('');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setIsClaiming(false);
    setClaimDescription('');
    setAnswers({});
    setError(null);
    setSuccessMsg(null);
  }, [item?.found_item_id]);

  if (!item) return null;

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenLogin();
      return;
    }

    setSubmitting(true);
    setError(null);

    const formattedResponses = Object.entries(answers).map(([qId, ans]) => ({
      questionId: Number(qId),
      responseText: ans,
    }));

    try {
      const res = await api.post('/claims', {
        foundItemId: item.found_item_id,
        claimDescription,
        responses: formattedResponses,
      });

      if (res.data.success) {
        setSuccessMsg('Your ownership claim has been submitted to campus administrators for review.');
        setIsClaiming(false);
        setTimeout(() => {
          onClaimSubmitted();
        }, 1200);
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit claim. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
              {item.category_name}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-xs font-mono text-slate-500">ID #{item.found_item_id}</span>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1"
          >
            ✕
          </button>
        </div>

        {/* Modal Scroll Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {successMsg && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Item Main Info */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-56 bg-slate-100 rounded-xl overflow-hidden flex items-center justify-center border border-slate-200">
              <ItemImage
                src={item.primary_image_url}
                alt={item.item_title}
                categoryName={item.category_name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 text-xs font-semibold rounded ${
                    item.status === 'AVAILABLE'
                      ? 'bg-emerald-100 text-emerald-800'
                      : item.status === 'RESERVED'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {item.status}
                </span>
                <span className="text-xs text-slate-400">·</span>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {new Date(item.found_datetime).toLocaleString()}
                </span>
              </div>

              <h2 className="text-xl font-bold text-slate-900">{item.item_title}</h2>
              <p className="text-xs text-slate-600 leading-relaxed">{item.public_description}</p>

              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    <strong>Discovery Location:</strong> {item.found_building_name || item.building_name} ({item.found_area_name || item.area_name})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    <strong>Custodian:</strong> {item.custodian_name || 'Campus Central Lost & Found Desk'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Verification Questions Notice */}
          {item.questions && item.questions.length > 0 && !isClaiming && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <HelpCircle className="w-4 h-4 text-indigo-600" />
                <span>Private Ownership Verification Required</span>
              </div>
              <p className="text-xs text-slate-500">
                The finder/staff attached {item.questions.length} private verification questions to this item. When you submit a claim, you will be prompted to answer them to establish proof of ownership.
              </p>
            </div>
          )}

          {/* Claim Submission Form */}
          {isClaiming ? (
            <form onSubmit={handleClaimSubmit} className="pt-4 border-t border-slate-200 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Submit Ownership Claim</h3>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  How can you prove this item belongs to you?
                </label>
                <textarea
                  required
                  rows={3}
                  value={claimDescription}
                  onChange={(e) => setClaimDescription(e.target.value)}
                  placeholder="Describe unique scratches, serial numbers, date/time lost, contents inside..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Security Questions from Item */}
              {item.questions && item.questions.length > 0 && (
                <div className="space-y-3 bg-indigo-50/50 p-4 rounded-xl border border-indigo-100">
                  <div className="text-xs font-semibold text-indigo-900">
                    Verification Questions (Responses evaluated confidentially by Admin)
                  </div>
                  {item.questions.map((q) => (
                    <div key={q.question_id}>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {q.question_text}
                      </label>
                      <input
                        type="text"
                        required
                        value={answers[q.question_id] || ''}
                        onChange={(e) =>
                          setAnswers({ ...answers, [q.question_id]: e.target.value })
                        }
                        placeholder="Your exact answer..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsClaiming(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm disabled:opacity-50"
                >
                  {submitting ? 'Submitting to Database...' : 'Confirm Claim Submission'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              <span className="text-xs text-slate-500">
                {item.status === 'AVAILABLE'
                  ? 'Is this your personal property? Click below to initiate verification.'
                  : 'This item is not currently accepting new ownership claims.'}
              </span>

              {item.status === 'AVAILABLE' && (
                <button
                  onClick={() => {
                    if (!currentUser) {
                      onOpenLogin();
                    } else {
                      setIsClaiming(true);
                    }
                  }}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors"
                >
                  {currentUser ? 'Claim This Item' : 'Sign In to Claim'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
