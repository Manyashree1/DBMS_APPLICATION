import React, { useState } from 'react';
import { LogIn, UserPlus, Shield, GraduationCap, Briefcase, Eye, EyeOff } from 'lucide-react';
import { api, User, setAuthToken } from '../api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: User) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [isRegister, setIsRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [campusEmail, setCampusEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Computer Science and Engineering');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [phone, setPhone] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (isRegister) {
        const res = await api.post('/auth/register', {
          fullName,
          campusEmail,
          password,
          department,
          registrationNumber,
          phone,
        });
        if (res.data.success) {
          if (res.data.token) {
            setAuthToken(res.data.token);
          }
          onAuthSuccess(res.data.user);
          onClose();
        }
      } else {
        const res = await api.post('/auth/login', {
          campusEmail,
          password,
        });
        if (res.data.success) {
          if (res.data.token) {
            setAuthToken(res.data.token);
          }
          onAuthSuccess(res.data.user);
          onClose();
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = (email: string) => {
    setCampusEmail(email);
    setPassword('Password123!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isRegister ? 'Student Registration' : 'Campus Sign In'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRegister ? 'Register your student profile on FindIT' : 'Access your reports, matches, and claims'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 text-sm font-medium p-1 rounded"
          >
            ✕
          </button>
        </div>

        {/* Quick Demo Role Picker */}
        {!isRegister && (
          <div className="px-6 pt-4 pb-2 bg-slate-50 border-b border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block mb-2">
              DBMS Evaluator Quick Select
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleQuickLogin('admin@findit.campus.edu')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-indigo-500 hover:text-indigo-600 flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
              >
                <Shield className="w-3.5 h-3.5 text-indigo-600" />
                <span>Admin</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('sjenkins@staff.campus.edu')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-indigo-500 hover:text-indigo-600 flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
              >
                <Briefcase className="w-3.5 h-3.5 text-emerald-600" />
                <span>Staff</span>
              </button>
              <button
                type="button"
                onClick={() => handleQuickLogin('aarav.patel@student.campus.edu')}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-indigo-500 hover:text-indigo-600 flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
              >
                <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                <span>Student</span>
              </button>
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
              {error}
            </div>
          )}

          {isRegister && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Legal Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Aarav Patel"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Registration No.</label>
                  <input
                    type="text"
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    placeholder="STU-2024-CS-042"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Computer Science and Engineering">CSE</option>
                    <option value="Electronics and Communication">ECE</option>
                    <option value="Mechanical Engineering">Mech</option>
                    <option value="Biotechnology">Biotech</option>
                    <option value="Business Administration">MBA</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Campus Email Address</label>
            <input
              type="email"
              required
              value={campusEmail}
              onChange={(e) => setCampusEmail(e.target.value)}
              placeholder="name@student.campus.edu"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">Password</label>
              {!isRegister && (
                <span className="text-[11px] text-slate-400 font-mono">Demo: Password123!</span>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 pr-9 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
          >
            {loading ? 'Processing...' : isRegister ? 'Create Student Account' : 'Sign In'}
          </button>

          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError(null);
              }}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
            >
              {isRegister ? 'Already have an account? Sign in here' : "New student? Register a new account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
