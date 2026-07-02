import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { login, clearError } from '../redux/authSlice';
import { Scale, Lock, Mail, Loader2, AlertCircle } from 'lucide-react';

const Login = () => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const { email, password } = formData;

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { token, loading, error } = useSelector((state) => state.auth);

  useEffect(() => {
    dispatch(clearError());
    if (token) {
      navigate('/');
    }
  }, [token, navigate, dispatch]);

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (!email || !password) return;
    dispatch(login({ email, password }));
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 p-8 bg-navy-900 border border-navy-800 rounded-2xl shadow-xl shadow-navy-950/50 relative overflow-hidden">
        {/* Decorative Gold Accent Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-gold-600 via-gold-400 to-gold-600"></div>

        {/* Headings */}
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gold-500/10 border border-gold-500/20 text-gold-500">
            <Scale className="h-6 w-6" />
          </div>
          <h2 className="mt-6 font-serif text-3xl font-bold tracking-tight text-white">
            Counselor Login
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Access secure Aegis Legal RAG environment
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="flex items-center gap-2 p-4 text-sm rounded-lg border border-red-500/20 bg-red-500/10 text-red-400 fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form className="mt-8 space-y-6" onSubmit={onSubmit}>
          <div className="space-y-4 rounded-md shadow-sm">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Professional Email Address
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={onChange}
                  className="block w-full rounded-lg border border-navy-800 bg-navy-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500 transition-all duration-250"
                  placeholder="name@firm.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Secret Security Password
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={password}
                  onChange={onChange}
                  className="block w-full rounded-lg border border-navy-800 bg-navy-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder-slate-500 focus:border-gold-500 focus:outline-none focus:ring-1 focus:ring-gold-500 transition-all duration-250"
                  placeholder="••••••••"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="submit"
              disabled={loading}
              className="group relative flex w-full justify-center rounded-lg bg-gradient-to-r from-gold-600 to-gold-500 px-4 py-3 text-sm font-semibold text-navy-950 hover:from-gold-550 hover:to-gold-450 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 transition-all duration-200 shadow-md shadow-gold-900/20 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                'Secure Authentication'
              )}
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-navy-800"></div>
              <span className="flex-shrink mx-4 text-slate-500 text-[10px] uppercase font-semibold">Or</span>
              <div className="flex-grow border-t border-navy-800"></div>
            </div>

            <button
              type="button"
              onClick={() => dispatch(login({ email: 'counsel@local.firm', password: 'localmode' }))}
              disabled={loading}
              className="flex w-full justify-center rounded-lg border border-gold-500/20 hover:border-gold-500/40 bg-gold-500/5 hover:bg-gold-500/10 px-4 py-3 text-sm font-semibold text-gold-400 hover:text-gold-300 transition-all duration-200 disabled:opacity-50"
            >
              Start in Local Counselor Mode
            </button>
          </div>
        </form>

        <div className="text-center text-sm text-slate-400 mt-4">
          Do not have credentials?{' '}
          <Link to="/register" className="font-semibold text-gold-400 hover:text-gold-300 hover:underline transition-all duration-200">
            Request Access
          </Link>
        </div>
      </div>
    </div>
  );
};

export default Login;
