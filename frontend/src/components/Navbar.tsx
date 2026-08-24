import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Activity,
  User as UserIcon,
  Stethoscope,
  ShieldCheck,
  LogOut,
  Calendar,
  Pill,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { Role } from '../types';

export const Navbar: React.FC = () => {
  const { user, logout, switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isDemoDropdownOpen, setIsDemoDropdownOpen] = useState(false);

  const handleSwitchRole = async (role: Role) => {
    setIsDemoDropdownOpen(false);
    await switchDemoRole(role);
    if (role === 'ADMIN') navigate('/admin');
    else if (role === 'DOCTOR') navigate('/doctor');
    else navigate('/patient');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-teal-600 to-teal-400 flex items-center justify-center text-white shadow-md shadow-teal-500/20 group-hover:scale-105 transition-transform">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-teal-700 to-emerald-600 bg-clip-text text-transparent">
                CareSync
              </span>
              <span className="hidden sm:inline-block ml-1.5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-teal-50 text-teal-700 border border-teal-200 rounded-full">
                AI Health
              </span>
            </div>
          </Link>

          {/* Navigation Links based on role */}
          {user && (
            <nav className="hidden md:flex items-center gap-1">
              {user.role === 'PATIENT' && (
                <>
                  <Link
                    to="/patient"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/patient'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Stethoscope className="w-4 h-4" />
                    Book Appointment
                  </Link>
                  <Link
                    to="/patient/appointments"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/patient/appointments'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                    My Appointments
                  </Link>
                  <Link
                    to="/patient/prescriptions"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/patient/prescriptions'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Pill className="w-4 h-4" />
                    Medications & Reminders
                  </Link>
                </>
              )}

              {user.role === 'DOCTOR' && (
                <>
                  <Link
                    to="/doctor"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/doctor'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Calendar className="w-4 h-4" />
                    Doctor Queue & AI Triage
                  </Link>
                  <Link
                    to="/doctor/leaves"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/doctor/leaves'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    Manage Leaves
                  </Link>
                </>
              )}

              {user.role === 'ADMIN' && (
                <>
                  <Link
                    to="/admin"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/admin'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Dashboard
                  </Link>
                  <Link
                    to="/admin/doctors"
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                      location.pathname === '/admin/doctors'
                        ? 'bg-teal-50 text-teal-700 font-bold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Stethoscope className="w-4 h-4" />
                    Manage Doctors
                  </Link>
                </>
              )}
            </nav>
          )}

          {/* Right Side: Demo Account Switcher & User Profile */}
          <div className="flex items-center gap-3">
            {/* Quick Demo Switcher Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsDemoDropdownOpen(!isDemoDropdownOpen)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50/80 text-amber-900 text-xs font-bold hover:bg-amber-100/80 transition-colors shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span className="hidden sm:inline">Role Switcher:</span>
                <span className="uppercase text-[11px] bg-amber-200/80 px-1.5 py-0.5 rounded">
                  {user?.role || 'Guest'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-amber-600" />
              </button>

              {isDemoDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-2 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Switch Test Account
                  </div>
                  <button
                    onClick={() => handleSwitchRole('PATIENT')}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <UserIcon className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="font-bold">Patient Portal</p>
                      <p className="text-[10px] text-slate-400">Alice Johnson</p>
                    </div>
                  </button>
                  <button
                    onClick={() => handleSwitchRole('DOCTOR')}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Stethoscope className="w-4 h-4 text-teal-600" />
                    <div>
                      <p className="font-bold">Doctor Portal</p>
                      <p className="text-[10px] text-slate-400">Dr. John Smith (Cardiology)</p>
                    </div>
                  </button>
                  <button
                    onClick={() => handleSwitchRole('ADMIN')}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <ShieldCheck className="w-4 h-4 text-rose-600" />
                    <div>
                      <p className="font-bold">Admin Portal</p>
                      <p className="text-[10px] text-slate-400">Dr. Sarah Connor</p>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {user ? (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                <div className="hidden sm:block text-right">
                  <p className="text-xs font-bold text-slate-800 leading-tight">{user.fullName}</p>
                  <p className="text-[10px] text-slate-400">{user.email}</p>
                </div>
                <button
                  onClick={logout}
                  title="Logout"
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:text-teal-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm shadow-teal-600/20 transition-colors"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
