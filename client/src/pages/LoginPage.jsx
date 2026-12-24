import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, HeartPulse, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import AdvisoryBanner from '../components/AdvisoryBanner.jsx';
import { Field } from '../components/UI.jsx';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

const DEMO_HINT = [
  { role: 'Admin', email: 'admin@medibalance.local', password: 'MediBalance@2026' },
  { role: 'Analyst', email: 'analyst@medibalance.local', password: 'Analyst@2026' },
  { role: 'Viewer', email: 'viewer@medibalance.local', password: 'Viewer@2026' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { error: showError, success } = useToast();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values) => {
    try {
      const user = await login(values.email, values.password);
      success(`Welcome back, ${user.name}.`);
      navigate('/', { replace: true });
    } catch (err) {
      showError(err?.message || 'Sign-in failed.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-900 via-navy-800 to-teal-700 p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center text-white">
          <span className="mx-auto mb-3 inline-flex rounded-xl bg-white/10 p-3">
            <HeartPulse className="h-8 w-8 text-teal-300" />
          </span>
          {/* <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight drop-shadow-lg mb-3">MediBalance</h1> */}
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight
                 bg-gradient-to-r from-white via-cyan-100 to-teal-300
                 bg-clip-text text-transparent
                 drop-shadow-[0_0_18px_rgba(45,212,191,0.25)]">
    MediBalance
  </h1>
          <p className="mt-1 text-sm text-teal-100">Hospital Resource Allocation</p>
          {/* <p className="mt-1 text-sm text-teal-100">Hospital Resource Allocation &amp; Surge Simulation</p> */}
        </div>

        <div className="card">
          <h2 className="mb-1 text-lg font-semibold text-navy-800">Sign in</h2>
          {/* <p className="mb-5 text-xs text-slate-500">Role-based access · Advisory simulation only</p> */}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Field label="Email" error={errors.email?.message}>
              <input type="email" autoComplete="username" className="input" placeholder="admin@medibalance.local" {...register('email')} />
            </Field>
            <Field label="Password" error={errors.password?.message}>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input pr-10"
                  placeholder="Enter your password"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <button type="submit" disabled={isSubmitting} className="btn-accent w-full py-2.5">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <button type="button" onClick={() => setShowDemo((v) => !v)} className="flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline">
              <ShieldAlert className="h-3.5 w-3.5" /> {showDemo ? 'Hide local demo credentials' : 'Show local demo credentials'}
            </button>
            {showDemo && (
              <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                <p className="text-slate-500">Seeded demonstration accounts (not .env secrets):</p>
                {DEMO_HINT.map((account) => (
                  <button
                    key={account.role}
                    type="button"
                    onClick={() => {
                      setValue('email', account.email);
                      setValue('password', account.password);
                    }}
                    className="flex w-full items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:border-teal-400"
                  >
                    <span className="font-medium text-navy-800">{account.role}</span>
                    <span className="text-slate-500">{account.email}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* <AdvisoryBanner text="All patients are synthetic and all priorities are fictional categories. Simulation and AI outputs are advisory and are not medically validated triage." /> */}
      </div>
    </div>
  );
}
