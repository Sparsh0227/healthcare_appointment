import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ApiService } from '../../services/api';
import { Activity, Lock, Mail, ArrowRight, ShieldCheck, Stethoscope, User as UserIcon } from 'lucide-react';
import { Role } from '../../types';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { login, switchDemoRole } = useAuth();
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await ApiService.login({ email, password });
      login(res.token, res.user);

      if (res.user.role === 'ADMIN') navigate('/admin');
      else if (res.user.role === 'DOCTOR') navigate('/doctor');
      else navigate('/patient');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoClick = async (role: Role) => {
    setLoading(true);
    setError(null);
    try {
      await switchDemoRole(role);
      if (role === 'ADMIN') navigate('/admin');
      else if (role === 'DOCTOR') navigate('/doctor');
      else navigate('/patient');
    } catch (err: any) {
      setError('Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-teal-50/20 to-slate-100">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-slate-200/80 shadow-xl shadow-slate-200/50">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 flex items-center justify-center text-white mx-auto mb-3 shadow-lg shadow-teal-600/30">
            <Activity className="w-7 h-7" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900">Welcome Back</h2>
          <p className="text-xs text-slate-500 mt-1">Sign in to your CareSync healthcare portal</p>
        </div>

        {/* 1-Click Demo Login Shortcuts */}
        <div className="mb-6 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider text-center mb-2">
            ⚡ Quick 1-Click Demo Sign-in
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleDemoClick('PATIENT')}
              className="p-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-all text-center text-xs group"
            >
              <UserIcon className="w-4 h-4 mx-auto mb-1 text-emerald-600 group-hover:scale-110 transition-transform" />
              <span className="font-bold text-slate-800 block text-[11px]">Patient</span>
              <span className="text-[9px] text-slate-400">Alice J.</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoClick('DOCTOR')}
              className="p-2 rounded-xl bg-white border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 transition-all text-center text-xs group"
            >
              <Stethoscope className="w-4 h-4 mx-auto mb-1 text-teal-600 group-hover:scale-110 transition-transform" />
              <span className="font-bold text-slate-800 block text-[11px]">Doctor</span>
              <span className="text-[9px] text-slate-400">Dr. Smith</span>
            </button>

            <button
              type="button"
              onClick={() => handleDemoClick('ADMIN')}
              className="p-2 rounded-xl bg-white border border-slate-200 hover:border-rose-500 hover:bg-rose-50/50 transition-all text-center text-xs group"
            >
              <ShieldCheck className="w-4 h-4 mx-auto mb-1 text-rose-600 group-hover:scale-110 transition-transform" />
              <span className="font-bold text-slate-800 block text-[11px]">Admin</span>
              <span className="text-[9px] text-slate-400">Sarah C.</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md shadow-teal-600/25 transition-all flex items-center justify-center gap-2 mt-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Sign in</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500 mt-6">
          Don't have an account?{' '}
          <Link to="/register" className="font-bold text-teal-600 hover:text-teal-700">
            Sign up as a Patient
          </Link>
        </p>
      </div>
    </div>
  );
};
