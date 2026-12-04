'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams } from 'next/navigation';
import { supabase } from '../../../lib/supabase';
import { jsPDF } from 'jspdf';
import {
  Bus,
  CheckCircle2,
  Download,
  IndianRupee,
  Phone,
  ShieldCheck,
  Clock,
  MapPin,
} from 'lucide-react';

// Replace this with your son's transporter actual UPI ID


function ParentPaymentContent() {
  const params = useParams();
  const invoiceId = params?.id as string;
  const [invoice, setInvoice] = useState<any>(null);
  const [TRANSPORTER_UPI_ID, setTransporterUpiId] = useState('rajneesh302@upi');
  const [TRANSPORTER_NAME, setTransporterName] = useState('SchoolBus Fee Manager');
  const [fyHistory, setFyHistory] = useState<any[]>([]);
  const [utrInput, setUtrInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (invoiceId) fetchInvoiceDetails();
  }, [invoiceId]);

  async function fetchInvoiceDetails() {
    setLoading(true);
     const { data: settingsData } = await supabase
      .from('settings')
      .select('agency_name, upi_id')
      .eq('id', 1)
      .single();
    if (settingsData) {
      setTransporterName(settingsData.agency_name);
      setTransporterUpiId(settingsData.upi_id);
    }
    const { data: invData } = await supabase
      .from('fee_ledger')
      .select(`
        *,
        students (
          *,
          buses (bus_number, driver_name, driver_phone),
          pickup:pickup_stop_id (stop_name),
          drop:drop_stop_id (stop_name)
        )
      `)
      .eq('id', invoiceId)
      .single();

    if (invData) {
      setInvoice(invData);
      // Fetch full Financial Year history for this student
      const { data: histData } = await supabase
        .from('fee_ledger')
        .select('*')
        .eq('student_id', invData.student_id)
        .eq('financial_year', invData.financial_year)
        .order('created_at', { ascending: true });

      if (histData) setFyHistory(histData);
    }
    setLoading(false);
  }

  // Submit 12-digit UPI UTR Reference for Transporter Verification
  async function handleUtrSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!utrInput.trim()) return;
    setSubmitting(true);
    await supabase
      .from('fee_ledger')
      .update({
        status: 'VERIFYING',
        payment_mode: 'UPI',
        upi_ref_number: utrInput.trim(),
      })
      .eq('id', invoiceId);

    setSubmitting(false);
    fetchInvoiceDetails();
  }

  // Generate Instant PDF Receipt in Browser (₹0 Server Cost)
  function downloadPdfReceipt(targetInv: any) {
    const doc = new jsPDF();
    const st = invoice.students;

    doc.setFillColor(245, 158, 11);
    doc.rect(0, 0, 210, 28, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(TRANSPORTER_NAME, 14, 18);

    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`OFFICIAL FEE RECEIPT`, 150, 18);

    doc.setTextColor(30, 41, 59);
    doc.setFontSize(11);
    let y = 42;
    const rows = [
      ['Receipt Number:', targetInv.receipt_number || 'PAID'],
      ['Financial Year:', targetInv.financial_year],
      ['Billing Month:', targetInv.billing_month],
      ['Payment Date:', targetInv.paid_at ? new Date(targetInv.paid_at).toLocaleDateString('en-IN') : '-'],
      ['Payment Mode:', `${targetInv.payment_mode || 'ONLINE'} ${targetInv.upi_ref_number ? `(UTR: ${targetInv.upi_ref_number})` : ''}`],
      ['Student Name:', st.full_name],
      ['School & Class:', `${st.school_name} (${st.class_section})`],
      ['Blood Group:', st.blood_group],
      ['Bus Number:', st.buses?.bus_number || 'Assigned'],
      ['Pick-up / Drop:', `${st.pickup?.stop_name || '-'} / ${st.drop?.stop_name || '-'}`],
    ];

    rows.forEach(([label, val]) => {
      doc.setFont('helvetica', 'bold');
      doc.text(label, 14, y);
      doc.setFont('helvetica', 'normal');
      doc.text(String(val), 70, y);
      y += 9;
    });

    doc.setDrawColor(200);
    doc.line(14, y + 2, 196, y + 2);
    y += 14;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`Total Amount Paid: Rs. ${targetInv.amount}/-`, 14, y);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'italic');
    doc.text('This is a computer-generated receipt and requires no physical signature.', 14, y + 18);

    doc.save(`BusFee_Receipt_${st.full_name}_${targetInv.billing_month}.pdf`);
  }
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading fee details...</div>;
  }

  if (!invoice) {
    return <div className="min-h-screen flex items-center justify-center text-rose-600 font-semibold">Invoice not found.</div>;
  }

  const st = invoice.students;
  const upiLink = `upi://pay?pa=${TRANSPORTER_UPI_ID}&pn=${encodeURIComponent(TRANSPORTER_NAME)}&am=${invoice.amount}&cu=INR&tn=${encodeURIComponent(`Bus Fee ${st.full_name} ${invoice.billing_month}`)}`;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      {/* Header */}
      <header className="bg-amber-500 text-slate-950 px-4 py-4 shadow-sm">
        <div className="max-w-md mx-auto flex items-center gap-2">
          <Bus className="w-6 h-6" />
          <div>
            <h1 className="font-bold text-lg leading-tight">{TRANSPORTER_NAME}</h1>
            <p className="text-xs font-medium text-slate-800">Parent Fee & Receipt Portal</p>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 mt-5 space-y-4">
        {/* Student Profile Card */}
        <div className="bg-white p-4 rounded-2xl border shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-lg">{st.full_name}</h2>
            <span className="px-2.5 py-0.5 text-xs font-bold bg-rose-100 text-rose-700 rounded-full">
              Blood: {st.blood_group}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {st.school_name} • Class <strong>{st.class_section}</strong>
          </p>
          <div className="pt-2 border-t text-xs text-slate-600 space-y-1">
            <p className="flex items-center gap-1.5">
              <Bus className="w-3.5 h-3.5 text-amber-600" />
              Bus: <strong>{st.buses?.bus_number || 'Assigned'}</strong>
              {st.buses?.driver_name && ` (${st.buses.driver_name} - ${st.buses.driver_phone})`}
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-amber-600" />
              Pick-up: <strong>{st.pickup?.stop_name || 'N/A'}</strong> | Drop: <strong>{st.drop?.stop_name || 'N/A'}</strong>
            </p>
          </div>
        </div>

        {/* Active Invoice Card */}
        <div className="bg-white p-5 rounded-2xl border shadow-sm space-y-4">
          <div className="flex justify-between items-center border-b pb-3">
            <div>
              <p className="text-xs text-slate-500 uppercase font-semibold">Billing Month</p>
              <p className="font-bold text-base">{invoice.billing_month} (FY {invoice.financial_year})</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500 uppercase font-semibold">Amount</p>
              <p className="text-2xl font-extrabold text-slate-900">₹{invoice.amount}</p>
            </div>
          </div>

          {invoice.status === 'PAID' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <div>
                <p className="font-bold text-emerald-800">Fee Paid Successfully</p>
                <p className="text-xs text-emerald-700">Receipt No: {invoice.receipt_number}</p>
              </div>
              <button
                onClick={() => downloadPdfReceipt(invoice)}
                className="w-full bg-emerald-600 text-white font-bold py-2.5 rounded-xl flex items-center justify-center gap-2 hover:bg-emerald-700"
              >
                <Download className="w-4 h-4" /> Download Official PDF Receipt
              </button>
            </div>
          )}

          {invoice.status === 'VERIFYING' && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center space-y-1">
              <Clock className="w-8 h-8 text-amber-600 mx-auto" />
              <p className="font-bold text-amber-900">Payment Under Verification</p>
              <p className="text-xs text-amber-800">
                UTR Submitted: <strong>{invoice.upi_ref_number}</strong>. Your PDF receipt will unlock as soon as the transporter confirms receipt.
              </p>
            </div>
          )}

          {invoice.status === 'PENDING' && (
            <div className="space-y-4">
              <a
                href={upiLink}
                className="w-full bg-slate-900 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-slate-800"
              >
                <IndianRupee className="w-4 h-4" /> Pay ₹{invoice.amount} via GPay / PhonePe / Paytm
              </a>

              <form onSubmit={handleUtrSubmit} className="pt-3 border-t space-y-2">
                <label className="block text-xs font-semibold text-slate-600">
                  Already paid via UPI? Enter 12-digit UPI Ref / UTR Number below:
                </label>
                <input
                  required
                  placeholder="e.g. 634512890412"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  className="w-full border rounded-xl px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-amber-500 text-slate-950 font-bold py-2.5 rounded-xl hover:bg-amber-400"
                >
                  {submitting ? 'Submitting...' : 'Submit UTR for Receipt'}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Financial Year History */}
        <div className="bg-white p-4 rounded-2xl border shadow-sm space-y-3">
          <h3 className="font-bold text-sm text-slate-700">FY {invoice.financial_year} Fee History</h3>
          <div className="divide-y">
            {fyHistory.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold">{h.billing_month}</p>
                  <p className="text-xs text-slate-500">₹{h.amount}</p>
                </div>
                {h.status === 'PAID' ? (
                  <button
                    onClick={() => downloadPdfReceipt(h)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Receipt
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-rose-600">{h.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1">
          <ShieldCheck className="w-4 h-4" /> 100% Direct UPI Payment • Zero Extra Charges
        </p>
      </main>
    </div>
  );
}
 export default function ParentPaymentPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500">Loading payment portal...</div>}>
      <ParentPaymentContent />
    </Suspense>
  );
}


