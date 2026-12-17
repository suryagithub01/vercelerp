import React, { useState } from 'react';
import {
  Stethoscope,
  Store,
  Check,
  X,
  ArrowRight,
  ShieldCheck,
  Printer,
  Sliders,
  CreditCard,
  Smartphone,
  Building2,
  CheckCircle2,
  Menu,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import VeralicaLockup, { VeralicaWordmark } from '../components/VeralicaBrand.jsx';

const MAIN_SITE_URL = import.meta.env.VITE_MAIN_SITE_URL || 'https://veralica.vercel.app';

const BILLING_CYCLES = [
  { key: 'Monthly', label: 'Monthly', months: 1, discount: 0, badge: '' },
  { key: 'Quarterly', label: 'Quarterly', months: 3, discount: 0.1, badge: 'Save 10%' },
  { key: 'Yearly', label: 'Yearly', months: 12, discount: 0.2, badge: 'Save 20%' },
];

const PLANS = {
  healthcare: [
    {
      name: 'Starter',
      monthlyPrice: 999,
      tagline: 'Solo Doctor / Clinic Only (No Medical Shop)',
      popular: false,
      features: [
        { label: 'Patient Registry & Medical History', included: true },
        { label: 'Appointments & Queue Management', included: true },
        { label: 'Custom White-Label Printed Prescriptions (Rx)', included: true },
        { label: 'Clinic GST Tax Invoices & 80mm Slips', included: true },
        { label: 'Your Own Clinic Logo & Brand Color', included: true },
        { label: 'In-House Pharmacy / Medical Shop Stock', included: false },
        { label: 'Pharma Suppliers & Purchase Orders', included: false },
        { label: 'Dashboard Analytics & Multi-User Team', included: false },
      ],
    },
    {
      name: 'Growth',
      monthlyPrice: 2499,
      tagline: 'Clinic + In-House Pharmacy & Staff',
      popular: true,
      features: [
        { label: 'Patient Registry & Medical History', included: true },
        { label: 'Appointments & Queue Management', included: true },
        { label: 'Prescriptions Linked to Live Pharmacy Stock', included: true },
        { label: 'Clinic GST Tax Invoices & 80mm Slips', included: true },
        { label: 'Your Own Clinic Logo & Brand Color', included: true },
        { label: 'In-House Pharmacy Stock & Expiry Alerts', included: true },
        { label: 'Pharma Suppliers & Purchase Orders', included: true },
        { label: 'Dashboard Analytics & Multi-Doctor Team', included: true },
      ],
    },
    {
      name: 'Enterprise',
      monthlyPrice: 4999,
      tagline: 'Multi-Specialty Hospitals & Chains',
      popular: false,
      features: [
        { label: 'Everything in Growth Plan', included: true },
        { label: 'Unlimited Doctors, Pharmacists & Staff', included: true },
        { label: 'Custom Prescription Layout & Print Rules', included: true },
        { label: 'Priority Onboarding & Custom Feature Toggles', included: true },
        { label: '100% White-Label Panel, Rx & GST Invoices', included: true },
        { label: 'Full Stock Audit Ledger & Batch Tracking', included: true },
        { label: 'Dedicated Account Manager', included: true },
        { label: 'Live Server Real-Time Sync', included: true },
      ],
    },
  ],
  business: [
    {
      name: 'Starter',
      monthlyPrice: 999,
      tagline: 'Single Retail Shop & Fast POS Billing',
      popular: false,
      features: [
        { label: 'Products & Stock Inventory Management', included: true },
        { label: 'Customizable Product Categories & Units', included: true },
        { label: 'A4 GST Tax Invoices (CGST + SGST + HSN)', included: true },
        { label: '80mm Thermal POS Receipt Slips', included: true },
        { label: '100% White-Label Store Logo & Branding', included: true },
        { label: 'Suppliers & Purchase Orders', included: false },
        { label: 'Revenue & Stock Analytics Charts', included: false },
        { label: 'Multi-User Staff / Cashier Accounts', included: false },
      ],
    },
    {
      name: 'Growth',
      monthlyPrice: 2499,
      tagline: 'Growing Retail Stores & Wholesalers',
      popular: true,
      features: [
        { label: 'Products & Stock Inventory Management', included: true },
        { label: 'Customizable Product Categories & Units', included: true },
        { label: 'A4 GST Tax Invoices (CGST + SGST + HSN)', included: true },
        { label: '80mm Thermal POS Receipt Slips', included: true },
        { label: '100% White-Label Store Logo & Branding', included: true },
        { label: 'Suppliers, POs & 1-Click Stock Receiving', included: true },
        { label: 'Revenue & Stock Analytics + Low-Stock Alerts', included: true },
        { label: 'Multi-User Staff & Cashiers', included: true },
      ],
    },
    {
      name: 'Enterprise',
      monthlyPrice: 4999,
      tagline: 'High-Volume Distributors & Chains',
      popular: false,
      features: [
        { label: 'Everything in Growth Plan', included: true },
        { label: 'Unlimited SKUs, Suppliers & Staff Accounts', included: true },
        { label: 'B2B Buyer GSTIN & Wholesale Tax Invoicing', included: true },
        { label: 'Full Stock Movement Audit Trail', included: true },
        { label: 'Custom Feature Controls & Priority Support', included: true },
        { label: '100% White-Label Panel & Thermal Slips', included: true },
        { label: 'Live Server Real-Time Sync', included: true },
        { label: 'Dedicated Onboarding Support', included: true },
      ],
    },
  ],
};

export default function Landing({ onOpenLogin }) {
  const [category, setCategory] = useState('business');
  const [cycle, setCycle] = useState('Monthly');
  const [mobileNav, setMobileNav] = useState(false);

  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [orderSubmitted, setOrderSubmitted] = useState(null);
  const [payMethod, setPayMethod] = useState('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    owner_name: '',
    owner_email: '',
    password: '',
    phone: '',
    gstin: '',
    address: '',
  });

  const cycleMeta = BILLING_CYCLES.find((c) => c.key === cycle) || BILLING_CYCLES[0];

  const calcPrice = (monthly) => {
    const raw = monthly * cycleMeta.months;
    const discounted = Math.round(raw * (1 - cycleMeta.discount));
    const effectiveMonthly = Math.round(discounted / cycleMeta.months);
    return { total: discounted, effectiveMonthly };
  };

  const openCheckout = (planObj) => {
    setError('');
    setOrderSubmitted(null);
    setCheckoutPlan(planObj);
  };

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api('/auth/register-workspace', {
        method: 'POST',
        body: {
          ...form,
          category,
          plan: checkoutPlan.name,
          billing_cycle: cycle,
        },
      });
      setOrderSubmitted(res);
      setForm({ name: '', owner_name: '', owner_email: '', password: '', phone: '', gstin: '', address: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const isHc = category === 'healthcare';
  const activePlans = PLANS[category];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A]">
      {/* Exact VERALICA-style Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#F7F8FA]/90 backdrop-blur-md border-b border-[#011F4B]/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4">
          <a href="#" className="shrink-0">
            <VeralicaLockup dark={false} showErpBadge={true} />
          </a>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium tracking-[0.01em] text-[#011F4B]/70">
            <a href="#how-it-works" className="hover:text-[#011F4B] transition">How It Works</a>
            <a href="#solutions" className="hover:text-[#011F4B] transition">Solutions</a>
            <a href="#advantage" className="hover:text-[#011F4B] transition">Advantage</a>
            <a href="#pricing" className="text-[#011F4B] font-semibold border-b-2 border-[#06C1A6] pb-0.5">
              Pricing & Plans
            </a>
            <a href={MAIN_SITE_URL} className="hover:text-[#011F4B] transition inline-flex items-center gap-1 text-xs">
              VERALICA <ExternalLink className="w-3 h-3 text-[#06C1A6]" />
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            <button
              onClick={onOpenLogin}
              className="px-4 py-2.5 rounded-lg bg-white border border-[#011F4B]/15 hover:border-[#011F4B]/35 text-[#011F4B] text-xs font-semibold uppercase tracking-[0.1em] cursor-pointer transition"
            >
              Sign In
            </button>
            <a
              href="#pricing"
              className="px-4 py-2.5 rounded-lg bg-[#011F4B] hover:bg-[#023877] text-white text-xs font-semibold uppercase tracking-[0.1em] inline-flex items-center gap-2 transition shadow-[0_8px_20px_-8px_rgba(1,31,75,0.45)]"
            >
              Choose Plan <ArrowRight className="w-3.5 h-3.5 text-[#06C1A6]" />
            </a>
          </div>

          <button
            onClick={() => setMobileNav(!mobileNav)}
            className="sm:hidden p-2 rounded-lg text-[#011F4B] hover:bg-[#011F4B]/5"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {mobileNav && (
          <div className="sm:hidden border-t border-[#011F4B]/10 bg-[#F7F8FA] px-4 py-4 space-y-3">
            <a href={MAIN_SITE_URL} className="block text-sm font-medium text-[#011F4B]">VERALICA Main Website ↗</a>
            <a href="#solutions" onClick={() => setMobileNav(false)} className="block text-sm font-medium text-[#011F4B]">Solutions</a>
            <a href="#advantage" onClick={() => setMobileNav(false)} className="block text-sm font-medium text-[#011F4B]">Advantage</a>
            <a href="#pricing" onClick={() => setMobileNav(false)} className="block text-sm font-semibold text-[#011F4B]">Pricing & Plans</a>
            <div className="pt-2 flex gap-2">
              <button onClick={onOpenLogin} className="flex-1 py-2.5 rounded-lg bg-white border border-[#011F4B]/15 text-[#011F4B] text-xs font-semibold uppercase tracking-[0.1em]">
                Sign In
              </button>
              <a href="#pricing" onClick={() => setMobileNav(false)} className="flex-1 py-2.5 rounded-lg bg-[#011F4B] text-white text-xs font-semibold uppercase tracking-[0.1em] text-center">
                Buy Plan
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Split Hero + Live Workspace Preview matching Figma Redesign */}
      <section className="relative overflow-hidden bg-white bg-architectural-grid border-b border-[#011F4B]/6">
        <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#06C1A6]/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-[#011F4B]/6 blur-3xl" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#E6FBF7] border border-[#06C1A6]/25 mb-5">
              <span className="w-2 h-2 rounded-full bg-[#06C1A6]" />
              <span className="font-mono font-semibold uppercase tracking-[0.14em] text-[10px] sm:text-[11px] text-[#011F4B]">
                Cloud ERP · Healthcare &amp; Business Retail
              </span>
            </div>

            <h1 className="font-display font-extrabold tracking-[-0.025em] leading-[1.06] text-4xl sm:text-5xl lg:text-[3.25rem] text-[#011F4B]">
              One Clean Workspace for{' '}
              <span className="bg-gradient-to-r from-[#011F4B] via-[#023877] to-[#06998A] bg-clip-text text-transparent">
                Your Clinic or Store.
              </span>
            </h1>

            <p className="mt-4 text-base sm:text-lg leading-relaxed text-[#011F4B]/72 max-w-lg mx-auto lg:mx-0">
              Manage patients, stock, GST bills, and thermal slips in one fast, white-labeled workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <a
                href="#pricing"
                onClick={() => setCategory('business')}
                className="px-6 py-3.5 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white font-semibold uppercase tracking-[0.12em] text-xs inline-flex items-center gap-2.5 shadow-[0_12px_28px_-10px_rgba(1,31,75,0.45)] transition"
              >
                Choose Your Plan <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
              </a>
              <a
                href="#how-it-works"
                className="px-6 py-3.5 rounded-xl bg-[#E6FBF7] hover:bg-[#d2f7ef] text-[#011F4B] font-semibold uppercase tracking-[0.12em] text-xs inline-flex items-center gap-2 transition"
              >
                See How It Works
              </a>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-5 text-xs font-semibold text-[#011F4B]/70">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6]" /> 5-Minute Setup</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6]" /> 100% Your Brand</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6]" /> Gmail &amp; UPI Ready</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-[#011F4B] text-white p-6 sm:p-7 shadow-2xl border border-white/10">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-[#06C1A6]">
                  Live Workspace Preview
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-white/80">
                  Zero Clutter
                </span>
              </div>
              <h3 className="text-lg font-bold text-white mb-4">Today at a Glance</h3>

              <div className="grid grid-cols-3 gap-2.5 mb-5">
                <div className="p-3 rounded-xl bg-white/8 border border-white/10">
                  <div className="text-[10px] text-slate-300">Revenue</div>
                  <div className="text-base font-extrabold text-white mt-0.5">₹48,250</div>
                </div>
                <div className="p-3 rounded-xl bg-white/8 border border-white/10">
                  <div className="text-[10px] text-slate-300">Queue</div>
                  <div className="text-base font-extrabold text-[#06C1A6] mt-0.5">14 Active</div>
                </div>
                <div className="p-3 rounded-xl bg-white/8 border border-white/10">
                  <div className="text-[10px] text-slate-300">Stock Alerts</div>
                  <div className="text-base font-extrabold text-amber-300 mt-0.5">3 Items</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 mb-5">
                <span className="px-3 py-1.5 rounded-full bg-[#06C1A6] text-[#011F4B] text-xs font-bold">+ New GST Bill</span>
                <span className="px-3 py-1.5 rounded-full bg-white/10 text-white text-xs font-semibold">+ Add Patient</span>
                <span className="px-3 py-1.5 rounded-full bg-white/10 text-white text-xs font-semibold">+ Receive Stock</span>
              </div>

              <div className="pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span>1-Click CSV &amp; JSON Backups</span>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="font-bold text-[#06C1A6] hover:underline cursor-pointer"
                >
                  Sign In →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Seamless 3-Step Onboarding */}
      <section id="how-it-works" className="py-14 sm:py-16 bg-[#F7F8FA] border-b border-[#011F4B]/6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-9">
            <div>
              <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#06C1A6] mb-1.5">
                Seamless 3-Step Onboarding
              </div>
              <h2 className="font-display font-bold tracking-[-0.02em] text-2xl sm:text-3xl text-[#011F4B]">
                Go Live in Minutes — Zero Guesswork
              </h2>
            </div>
            <a href="#pricing" className="text-xs font-bold text-[#011F4B] hover:text-[#06C1A6] uppercase tracking-wider">
              Start Step 1 Now →
            </a>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {[
              ['01', 'Pick a Plan', 'Select Healthcare or Business ERP and submit your details.'],
              ['02', 'Pay & Confirm UTR', 'Pay via UPI or link from your email and submit your UTR.'],
              ['03', 'Get ID & Password', 'Receive your login details by email and start right away.'],
            ].map(([num, title, desc]) => (
              <div key={num} className="bg-white rounded-2xl border border-[#011F4B]/10 p-6 shadow-xs">
                <span className="inline-block px-3 py-1 rounded-full bg-[#E6FBF7] text-[#011F4B] text-[11px] font-bold uppercase tracking-wider mb-3">
                  Step {num}
                </span>
                <h3 className="text-lg font-bold text-[#011F4B] mb-1.5">{title}</h3>
                <p className="text-xs sm:text-sm text-[#011F4B]/70 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Two Dedicated Categories */}
      <section id="solutions" className="py-16 sm:py-20 bg-white border-b border-[#011F4B]/6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto mb-10">
            <h2 className="font-display font-bold tracking-[-0.02em] text-3xl sm:text-4xl text-[#011F4B]">
              Two Systems. Zero Clutter.
            </h2>
            <p className="text-sm sm:text-base text-[#011F4B]/70 mt-2">
              Clinics see only healthcare tools. Stores see only retail tools.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-[#F7F8FA] rounded-3xl border border-[#011F4B]/8 p-7 sm:p-8 hover:border-[#06C1A6]/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-[#011F4B] text-[#06C1A6] flex items-center justify-center mb-5">
                <Stethoscope className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-[#011F4B]">Healthcare &amp; Clinic ERP</h3>
              <p className="text-sm text-[#011F4B]/70 mt-1 mb-5">
                For doctors, clinics, and in-house pharmacies.
              </p>
              <ul className="space-y-2.5 text-sm text-[#011F4B]/85 mb-6">
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Patient Profiles &amp; Visit History</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Appointments &amp; Status Queue</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Custom Printed Rx &amp; Pharmacy Stock</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> GST Bills &amp; 80mm Patient Slips</li>
              </ul>
              <a
                href="#pricing"
                onClick={() => setCategory('healthcare')}
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#011F4B] hover:text-[#023877]"
              >
                Explore Healthcare Plans <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
              </a>
            </div>

            <div className="bg-[#F7F8FA] rounded-3xl border border-[#011F4B]/8 p-7 sm:p-8 hover:border-[#06C1A6]/50 transition">
              <div className="w-12 h-12 rounded-2xl bg-[#011F4B] text-[#06C1A6] flex items-center justify-center mb-5">
                <Store className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-[#011F4B]">Business &amp; Retailer ERP</h3>
              <p className="text-sm text-[#011F4B]/70 mt-1 mb-5">
                For retail stores, supermarkets, and wholesalers.
              </p>
              <ul className="space-y-2.5 text-sm text-[#011F4B]/85 mb-6">
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Products, Categories &amp; Barcodes</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Fast POS Billing &amp; Auto Stock</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> A4 GST Invoices &amp; 80mm Slips</li>
                <li className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#06C1A6] shrink-0" /> Suppliers, POs &amp; CSV Backups</li>
              </ul>
              <a
                href="#pricing"
                onClick={() => setCategory('business')}
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#011F4B] hover:text-[#023877]"
              >
                Explore Business Plans <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Navy VERALICA Advantage Section */}
      <section id="advantage" className="py-16 sm:py-20 bg-[#011F4B] bg-architectural-grid-dark text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display font-bold tracking-[-0.02em] text-3xl sm:text-4xl text-white">
              Your Brand. Zero Compromise.
            </h2>
          </div>

          <div className="grid sm:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#06C1A6]/15 text-[#06C1A6] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white">100% White-Label Prints</h3>
              <p className="text-sm text-white/70 leading-relaxed">
                Every invoice, slip, and Rx shows only your logo and colors.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#06C1A6]/15 text-[#06C1A6] flex items-center justify-center">
                <Printer className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white">GST Invoices &amp; 80mm Slips</h3>
              <p className="text-sm text-white/70 leading-relaxed">
                Print A4 CGST/SGST invoices or 80mm counter receipts in 1 click.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#06C1A6]/15 text-[#06C1A6] flex items-center justify-center">
                <Sliders className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-white">Live Sync &amp; Easy Backups</h3>
              <p className="text-sm text-white/70 leading-relaxed">
                Works on desktop, tablet, and mobile with 1-click CSV &amp; JSON backups.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Self-Service Pricing Section */}
      <section id="pricing" className="py-16 sm:py-24 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-xl mx-auto mb-8">
            <h2 className="font-display font-bold tracking-[-0.02em] text-3xl sm:text-4xl text-[#011F4B]">
              Simple Plans
            </h2>
            <p className="text-sm text-[#011F4B]/70 mt-2">
              Pick your category and billing cycle.
            </p>
          </div>

          {/* Category Switcher */}
          <div className="flex justify-center mb-6">
            <div className="inline-flex p-1.5 rounded-2xl bg-white border border-[#011F4B]/10 shadow-xs">
              <button
                onClick={() => setCategory('healthcare')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition cursor-pointer ${
                  isHc ? 'bg-[#011F4B] text-white shadow-sm' : 'text-[#011F4B]/70 hover:text-[#011F4B]'
                }`}
              >
                <Stethoscope className={`w-4 h-4 ${isHc ? 'text-[#06C1A6]' : ''}`} /> Healthcare ERP
              </button>
              <button
                onClick={() => setCategory('business')}
                className={`px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-[0.08em] inline-flex items-center gap-2 transition cursor-pointer ${
                  !isHc ? 'bg-[#011F4B] text-white shadow-sm' : 'text-[#011F4B]/70 hover:text-[#011F4B]'
                }`}
              >
                <Store className={`w-4 h-4 ${!isHc ? 'text-[#06C1A6]' : ''}`} /> Business / Retailer ERP
              </button>
            </div>
          </div>

          {/* Billing Cycle Switcher */}
          <div className="flex justify-center mb-10">
            <div className="inline-flex flex-wrap justify-center gap-2">
              {BILLING_CYCLES.map((c) => (
                <button
                  key={c.key}
                  onClick={() => setCycle(c.key)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-[0.08em] border transition cursor-pointer inline-flex items-center gap-1.5 ${
                    cycle === c.key
                      ? 'bg-[#011F4B] text-white border-[#011F4B]'
                      : 'bg-white text-[#011F4B]/70 border-[#011F4B]/12 hover:border-[#011F4B]/30'
                  }`}
                >
                  {c.label}
                  {c.badge && (
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${cycle === c.key ? 'bg-[#06C1A6] text-[#011F4B]' : 'bg-[#06C1A6]/15 text-[#011F4B]'}`}>
                      {c.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Plan Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {activePlans.map((plan) => {
              const { total, effectiveMonthly } = calcPrice(plan.monthlyPrice);
              return (
                <div
                  key={plan.name}
                  className={`relative bg-white rounded-3xl p-7 flex flex-col justify-between transition ${
                    plan.popular
                      ? 'border-2 border-[#011F4B] shadow-[0_20px_45px_-20px_rgba(1,31,75,0.3)]'
                      : 'border border-[#011F4B]/10 shadow-xs'
                  }`}
                >
                  {plan.popular && (
                    <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] bg-[#06C1A6] text-[#011F4B]">
                      Most Popular
                    </span>
                  )}

                  <div>
                    <div className="text-lg font-extrabold text-[#011F4B]">{plan.name}</div>
                    <p className="text-xs text-[#011F4B]/65 mt-1">{plan.tagline}</p>

                    <div className="mt-5 pb-5 border-b border-[#011F4B]/8">
                      <div className="flex items-baseline gap-1">
                        <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#011F4B]">
                          ₹{effectiveMonthly.toLocaleString('en-IN')}
                        </span>
                        <span className="text-xs text-[#011F4B]/60 font-medium">/month</span>
                      </div>
                      <div className="text-xs text-[#011F4B]/60 mt-1">
                        {cycle === 'Monthly'
                          ? 'Billed monthly'
                          : `Billed ₹${total.toLocaleString('en-IN')} ${cycle.toLowerCase()}`}
                      </div>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs sm:text-sm">
                      {plan.features.map((feat) => (
                        <li key={feat.label} className={`flex items-start gap-2.5 ${feat.included ? 'text-[#011F4B]/85' : 'text-slate-400 line-through'}`}>
                          {feat.included ? (
                            <Check className="w-4 h-4 mt-0.5 shrink-0 text-[#06C1A6]" />
                          ) : (
                            <X className="w-4 h-4 mt-0.5 shrink-0 text-slate-300" />
                          )}
                          <span>{feat.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    onClick={() => openCheckout(plan)}
                    className={`mt-7 w-full py-3.5 px-4 rounded-xl text-xs font-bold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                      plan.popular
                        ? 'bg-[#011F4B] hover:bg-[#023877] text-white shadow-[0_12px_28px_-10px_rgba(1,31,75,0.45)]'
                        : 'bg-white border border-[#011F4B]/20 hover:bg-[#011F4B] hover:text-white text-[#011F4B]'
                    }`}
                  >
                    Buy {plan.name} Plan <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dark Navy VERALICA Footer */}
      <footer className="bg-[#011F4B] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-wrap items-start justify-between gap-8 pb-8 border-b border-white/10">
            <div className="max-w-md space-y-3">
              <VeralicaLockup dark={true} showErpBadge={true} />
              <p className="text-xs text-white/70 leading-relaxed">
                Simple, white-labeled cloud ERP for healthcare clinics and retail businesses.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-white/75">
              <a href={MAIN_SITE_URL} className="hover:text-[#06C1A6] transition inline-flex items-center gap-1">
                VERALICA Main Site <ExternalLink className="w-3 h-3" />
              </a>
              <a href="#pricing" className="hover:text-[#06C1A6] transition">Pricing & Plans</a>
              <button onClick={onOpenLogin} className="hover:text-[#06C1A6] transition cursor-pointer">
                Client Login
              </button>
            </div>
          </div>

          <div className="pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-white/60">
            <div>© 2026 Veralica. All rights reserved.</div>
            <div className="font-display font-medium uppercase tracking-[0.26em] text-[0.58rem] text-white/70">
              DRIVEN BY VISION
            </div>
          </div>
        </div>
      </footer>

      {/* Self-Service Plan Checkout Modal */}
      <Modal
        open={Boolean(checkoutPlan)}
        onClose={() => {
          setCheckoutPlan(null);
          setOrderSubmitted(null);
        }}
        title={
          orderSubmitted
            ? 'Subscription Order Submitted'
            : checkoutPlan
            ? `Subscribe — ${isHc ? 'Healthcare' : 'Business Retailer'} ${checkoutPlan.name} Plan`
            : ''
        }
        subtitle={
          orderSubmitted
            ? `Workspace Reference: ${orderSubmitted.workspace_code}`
            : checkoutPlan
            ? `${cycle} Subscription • Activated upon payment verification`
            : ''
        }
        maxWidth="max-w-2xl"
      >
        {orderSubmitted ? (
          <div className="py-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#06C1A6]/15 text-[#06C1A6] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-[#011F4B]">Thank you! Request Received</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {orderSubmitted.message}
            </p>
            <div className="inline-block px-4 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#011F4B]/10 text-xs font-mono font-bold text-[#011F4B]">
              Order Ref: {orderSubmitted.workspace_code} • {orderSubmitted.plan} ({orderSubmitted.billing_cycle})
            </div>
            <div className="pt-2">
              <button
                onClick={() => {
                  setCheckoutPlan(null);
                  setOrderSubmitted(null);
                }}
                className="px-6 py-2.5 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white text-xs font-bold uppercase tracking-[0.12em] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          checkoutPlan && (
          <form onSubmit={handleCheckoutSubmit} className="space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {error}
              </div>
            )}

            {(() => {
              const { total } = calcPrice(checkoutPlan.monthlyPrice);
              const gst = Math.round(total * 0.18);
              const payable = total + gst;
              return (
                <div className="p-4 rounded-2xl bg-[#F7F8FA] border border-[#011F4B]/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-[#011F4B] text-sm">
                      VERALICA ERP — {isHc ? 'Healthcare' : 'Business Retailer'} ({checkoutPlan.name})
                    </div>
                    <div className="text-[#011F4B]/65">
                      Billing Cycle: <strong>{cycle}</strong> • Plan ₹{total.toLocaleString('en-IN')} + 18% GST ₹{gst.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#011F4B]/50 uppercase font-semibold">Total Payable</div>
                    <div className="text-xl font-extrabold text-[#011F4B]">₹{payable.toLocaleString('en-IN')}</div>
                  </div>
                </div>
              );
            })()}

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {isHc ? 'Clinic / Hospital Name *' : 'Business / Store Name *'}
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={isHc ? 'e.g. Sunrise Heart Clinic' : 'e.g. Royal Electronics & Mart'}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Full Name *</label>
                <input
                  required
                  value={form.owner_name}
                  onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Phone Number *</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Owner Login Email *</label>
                <input
                  type="email"
                  required
                  value={form.owner_email}
                  onChange={(e) => setForm({ ...form, owner_email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Create Password *</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min 6 characters"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GSTIN (Optional)</label>
                <input
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                  placeholder="29AABCV1234F1Z5"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">City / Address</label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop / Clinic address"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-2">Select Payment Method</label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { k: 'UPI', label: 'UPI / QR', icon: Smartphone },
                  { k: 'Card', label: 'Credit / Debit', icon: CreditCard },
                  { k: 'NetBanking', label: 'Net Banking', icon: Building2 },
                ].map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.k}
                      type="button"
                      onClick={() => setPayMethod(m.k)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition ${
                        payMethod === m.k
                          ? 'border-[#011F4B] bg-[#011F4B] text-white'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className={`w-4 h-4 ${payMethod === m.k ? 'text-[#06C1A6]' : ''}`} />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-[#011F4B] hover:bg-[#023877] text-white text-xs font-bold uppercase tracking-[0.12em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Submitting Order...' : `Submit Order (${payMethod})`}
                <ArrowRight className="w-4 h-4 text-[#06C1A6]" />
              </button>
            </div>
          </form>
          )
        )}
      </Modal>
    </div>
  );
}
