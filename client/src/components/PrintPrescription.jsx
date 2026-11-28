import React, { useState, useEffect } from 'react';
import { Printer, X, Stethoscope, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { openWhatsApp, buildPrescriptionMessage } from '../utils/whatsapp.js';

const BORDER_COLOR = {
  teal: 'border-teal-600 text-teal-700',
  indigo: 'border-indigo-600 text-indigo-700',
  blue: 'border-blue-600 text-blue-700',
  emerald: 'border-emerald-600 text-emerald-700',
  rose: 'border-rose-600 text-rose-700',
  slate: 'border-slate-700 text-slate-800',
};

export default function PrintPrescription({ prescription, onClose }) {
  const { settings } = useAuth();
  const [opts, setOpts] = useState({
    show_logo: true,
    show_address: true,
    show_reg_no: true,
    show_vitals: true,
    show_allergies: true,
    show_signature: true,
    header_note: '',
  });

  useEffect(() => {
    if (settings?.rx_config) {
      setOpts((prev) => ({ ...prev, ...settings.rx_config }));
    }
  }, [settings, prescription]);

  if (!prescription) return null;

  const accent = BORDER_COLOR[settings.brand_color] || BORDER_COLOR.teal;
  const toggle = (k) => setOpts((o) => ({ ...o, [k]: !o[k] }));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden print:shadow-none print:rounded-none print:max-w-none">
        {/* Toolbar + Quick Print Customizer (hidden when printing) */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5 no-print">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-700">Prescription Preview — {prescription.rx_number}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openWhatsApp(prescription.patient_phone, buildPrescriptionMessage(prescription, settings))}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp Rx
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Print Rx
              </button>
              <button onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-semibold text-slate-500">Show on Print:</span>
            {[
              ['show_logo', 'Logo'],
              ['show_address', 'Address'],
              ['show_reg_no', 'Reg No.'],
              ['show_vitals', 'Vitals'],
              ['show_allergies', 'Allergies'],
              ['show_signature', 'Signature'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => toggle(k)}
                className={`px-2 py-0.5 rounded-full font-semibold border cursor-pointer ${
                  opts[k] ? 'bg-teal-50 border-teal-300 text-teal-800' : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                {opts[k] ? '✓ ' : ''}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Printable White-Label Prescription */}
        <div className="print-area p-8 print:p-6 text-slate-900">
          {opts.header_note && (
            <div className="text-center text-xs font-semibold text-slate-500 mb-3 uppercase tracking-wide">
              {opts.header_note}
            </div>
          )}

          {/* Clinic's Own Brand Header */}
          <div className={`flex items-start justify-between border-b-2 pb-4 mb-6 ${accent.split(' ')[0]}`}>
            <div className="flex items-start gap-3">
              {opts.show_logo &&
                (settings.logo_url ? (
                  <img src={settings.logo_url} alt={settings.business_name} className="w-14 h-14 rounded-xl object-contain border border-slate-200" />
                ) : (
                  <Stethoscope className={`w-7 h-7 mt-0.5 ${accent.split(' ')[1]}`} />
                ))}
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{settings.business_name}</h1>
                {settings.clinic_subtitle && <p className="text-xs text-slate-500 mt-0.5">{settings.clinic_subtitle}</p>}
                {opts.show_address && settings.address && <p className="text-xs text-slate-600 mt-1">{settings.address}</p>}
                <p className="text-xs text-slate-600">
                  {settings.phone ? `Phone: ${settings.phone}` : ''}
                  {settings.phone && settings.email ? ' • ' : ''}
                  {settings.email ? `Email: ${settings.email}` : ''}
                </p>
                {opts.show_reg_no && settings.reg_number && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Reg / License No: <span className="font-mono font-semibold">{settings.reg_number}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="text-right">
              <div className={`text-sm font-bold ${accent.split(' ')[1]}`}>{prescription.doctor_name}</div>
              <div className="text-xs text-slate-600">{prescription.doctor_specialization}</div>
              <div className="mt-2 inline-block px-2.5 py-1 rounded bg-slate-100 text-xs font-mono font-semibold">
                {prescription.rx_number}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Date: {new Date(prescription.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>

          {/* Patient Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6 text-xs">
            <div>
              <div className="text-slate-400 uppercase font-semibold">Patient</div>
              <div className="font-bold text-slate-900 text-sm mt-0.5">{prescription.patient_name}</div>
              <div className="text-slate-500">{prescription.patient_code}</div>
            </div>
            <div>
              <div className="text-slate-400 uppercase font-semibold">Gender / DOB</div>
              <div className="font-semibold text-slate-800 mt-0.5">
                {prescription.patient_gender || '—'} {prescription.patient_dob ? `(${prescription.patient_dob})` : ''}
              </div>
            </div>
            <div>
              <div className="text-slate-400 uppercase font-semibold">Phone</div>
              <div className="font-semibold text-slate-800 mt-0.5">{prescription.patient_phone || '—'}</div>
            </div>
            {opts.show_allergies && (
              <div>
                <div className="text-slate-400 uppercase font-semibold">Allergies</div>
                <div className="font-semibold text-rose-700 mt-0.5">{prescription.patient_allergies || 'None reported'}</div>
              </div>
            )}
          </div>

          {/* Diagnosis & Vitals */}
          <div className="mb-6 space-y-2 text-sm">
            <div>
              <span className="font-semibold text-slate-600">Diagnosis: </span>
              <span className="font-bold text-slate-900">{prescription.diagnosis}</span>
            </div>
            {opts.show_vitals && prescription.vitals && (
              <div>
                <span className="font-semibold text-slate-600">Vitals: </span>
                <span className="text-slate-800">{prescription.vitals}</span>
              </div>
            )}
          </div>

          {/* Rx Table */}
          <div className="mb-6">
            <div className={`text-2xl font-serif font-bold mb-2 ${accent.split(' ')[1]}`}>℞</div>
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-y border-slate-300 text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Medicine</th>
                  <th className="py-2 pr-3">Dosage</th>
                  <th className="py-2 pr-3">Frequency</th>
                  <th className="py-2 pr-3">Duration</th>
                  <th className="py-2 text-right">Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(prescription.items || []).map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="py-2.5 pr-3 text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{item.medicine_name}</td>
                    <td className="py-2.5 pr-3">{item.dosage || '—'}</td>
                    <td className="py-2.5 pr-3">{item.frequency || '—'}</td>
                    <td className="py-2.5 pr-3">{item.duration || '—'}</td>
                    <td className="py-2.5 text-right font-medium">{item.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {prescription.notes && (
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-sm mb-8">
              <div className="text-xs font-bold uppercase text-amber-800 mb-1">Clinical Advice / Follow-up</div>
              <p className="text-slate-800">{prescription.notes}</p>
            </div>
          )}

          {/* White-label Footer (Clinic's own footer only — no Veralica branding) */}
          <div className="flex items-end justify-between pt-8 mt-8 border-t border-slate-200 text-xs text-slate-500">
            <div className="max-w-sm">
              {settings.print_footer || `Thank you for visiting ${settings.business_name}.`}
            </div>
            {opts.show_signature && (
              <div className="text-right">
                <div className="w-44 border-b border-slate-400 mb-1.5 ml-auto" />
                <div className="font-semibold text-slate-800">{prescription.doctor_name}</div>
                <div>Authorized Medical Signature</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
