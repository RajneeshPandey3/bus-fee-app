'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import {
  Bus,
  MapPin,
  Users,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Plus,
  CheckCircle2,
  Clock,
    FileText,
   Search,
   Settings,
   Lock,
} from 'lucide-react';

export default function TransporterDashboard() {
  const [activeTab, setActiveTab] = useState<'billing' | 'students' | 'fleet' | 'settings'>('billing');
  const [financialYear, setFinancialYear] = useState('2026-27');
  const [billingMonth, setBillingMonth] = useState('December 2026');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Data States
  const [buses, setBuses] = useState<any[]>([]);
  const [stops, setStops] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  // Admin PIN & White-Label Settings States
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [settingsForm, setSettingsForm] = useState({
    agency_name: 'SchoolBus Fee Manager',
    upi_id: 'rajneesh302@upi',
    admin_pin: '1234',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Form States
  const [busForm, setBusForm] = useState({ bus_number: '', driver_name: '', driver_phone: '' });
  const [stopForm, setStopForm] = useState({ bus_id: '', stop_name: '', distance_km: '', monthly_fee: '' });
  const [studentForm, setStudentForm] = useState({
    full_name: '',
    school_name: '',
    class_section: '',
    blood_group: 'O+',
    parent_name: '',
    parent_phone: '',
    bus_id: '',
    pickup_stop_id: '',
    drop_stop_id: '',
    monthly_fee: 0,
  });

  useEffect(() => {
    fetchAllData();
  }, [financialYear, billingMonth]);

  async function fetchAllData() {
    setLoading(true);
      const [busesRes, stopsRes, studentsRes, ledgerRes, settingsRes] = await Promise.all([
      supabase.from('buses').select('*').order('created_at', { ascending: true }),
      supabase.from('stops').select('*, buses(bus_number)').order('distance_km', { ascending: true }),
      supabase
        .from('students')
        .select('*, buses(bus_number), pickup:pickup_stop_id(stop_name), drop:drop_stop_id(stop_name)')
        .order('full_name', { ascending: true }),
      supabase
        .from('fee_ledger')
        .select('*, students(full_name, parent_name, parent_phone, buses(bus_number))')
        .eq('financial_year', financialYear)
        .eq('billing_month', billingMonth)
        .order('created_at', { ascending: true }),
      supabase.from('settings').select('*').eq('id', 1).single(),
    ]);

    if (busesRes.data) setBuses(busesRes.data);
    if (stopsRes.data) setStops(stopsRes.data);
    if (studentsRes.data) setStudents(studentsRes.data);
    if (ledgerRes.data) setLedger(ledgerRes.data);
    if (settingsRes.data) {
      setSettingsForm({
        agency_name: settingsRes.data.agency_name,
        upi_id: settingsRes.data.upi_id,
        admin_pin: settingsRes.data.admin_pin,
      });
    }
    setLoading(false);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    const { error } = await supabase
      .from('settings')
      .update({
        agency_name: settingsForm.agency_name,
        upi_id: settingsForm.upi_id,
        admin_pin: settingsForm.admin_pin,
      })
      .eq('id', 1);
    setSavingSettings(false);
    if (!error) {
      alert('Agency settings saved! All parent portals and receipts will now use these details.');
    }
  }

  function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (pinInput === settingsForm.admin_pin) {
      setIsUnlocked(true);
      setPinError('');
    } else {
      setPinError('Incorrect PIN. Default PIN is 1234.');
    }
  }

    // Add New Bus
  async function handleAddBus(e: React.FormEvent) {
    e.preventDefault();
    if (!busForm.bus_number) return;
    await supabase.from('buses').insert([busForm]);
    setBusForm({ bus_number: '', driver_name: '', driver_phone: '' });
    fetchAllData();
  }

  // Add Distance-Based Stop
  async function handleAddStop(e: React.FormEvent) {
    e.preventDefault();
    if (!stopForm.stop_name || !stopForm.monthly_fee) return;
    await supabase.from('stops').insert([
      {
        bus_id: stopForm.bus_id || null,
        stop_name: stopForm.stop_name,
        distance_km: Number(stopForm.distance_km) || 0,
        monthly_fee: Number(stopForm.monthly_fee),
      },
    ]);
    setStopForm({ bus_id: '', stop_name: '', distance_km: '', monthly_fee: '' });
    fetchAllData();
  }

  // Auto-set fee when pick-up stop changes
  function handlePickupStopChange(stopId: string) {
    const selectedStop = stops.find((s) => s.id === stopId);
    setStudentForm({
      ...studentForm,
      pickup_stop_id: stopId,
      drop_stop_id: studentForm.drop_stop_id || stopId,
      monthly_fee: selectedStop ? selectedStop.monthly_fee : studentForm.monthly_fee,
    });
  }

  // Add Student
  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!studentForm.full_name || !studentForm.parent_phone) return;
    await supabase.from('students').insert([
      {
        ...studentForm,
        bus_id: studentForm.bus_id || null,
        pickup_stop_id: studentForm.pickup_stop_id || null,
        drop_stop_id: studentForm.drop_stop_id || null,
      },
    ]);
    setStudentForm({
      full_name: '',
      school_name: '',
      class_section: '',
      blood_group: 'O+',
      parent_name: '',
      parent_phone: '',
      bus_id: '',
      pickup_stop_id: '',
      drop_stop_id: '',
      monthly_fee: 0,
    });
    fetchAllData();
    alert('Student added successfully!');
  }

  // Generate Monthly Bills for All Active Students
  async function generateMonthlyBills() {
    const existingStudentIds = new Set(ledger.map((item) => item.student_id));
    const newBills = students
      .filter((st) => !existingStudentIds.has(st.id))
      .map((st) => ({
        student_id: st.id,
        financial_year: financialYear,
        billing_month: billingMonth,
        amount: st.monthly_fee,
        status: 'PENDING',
      }));

    if (newBills.length === 0) {
      alert(`All active students already have bills generated for ${billingMonth}.`);
      return;
    }

    await supabase.from('fee_ledger').insert(newBills);
    fetchAllData();
    alert(`Generated ${newBills.length} bills for ${billingMonth}!`);
  }

  // Mark Invoice Paid (Cash or Approve UPI)
  async function markAsPaid(invoiceId: string, mode: 'CASH' | 'UPI') {
    const receiptNum = `REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    await supabase
      .from('fee_ledger')
      .update({
        status: 'PAID',
        payment_mode: mode,
        receipt_number: receiptNum,
        paid_at: new Date().toISOString(),
      })
      .eq('id', invoiceId);
    fetchAllData();
  }

  // WhatsApp & SMS Deep Links
  function sendReminder(item: any, channel: 'whatsapp' | 'sms') {
    const phone = item.students?.parent_phone?.replace(/\D/g, '');
    const formattedPhone = phone.length === 10 ? `91${phone}` : phone;
    const payLink = `${window.location.origin}/pay/${item.id}`;
    const msg = `Dear ${item.students?.parent_name}, school bus fee of Rs.${item.amount} for ${item.students?.full_name} (${item.billing_month}) is due. Pay online & download receipt here: ${payLink}`;

    if (channel === 'whatsapp') {
      const waUrl = new URL('https://example.com');
      waUrl.hostname = 'api.' + 'whatsapp.com';
      waUrl.pathname = '/send';
      waUrl.searchParams.set('phone', formattedPhone);
      waUrl.searchParams.set('text', msg);
     window.open(waUrl.toString(), '_blank');
    } else {
      const smsUrl = 'sms:+' + formattedPhone + '?body=' + encodeURIComponent(msg);
      window.open(smsUrl, '_blank');
    }
  }


  // Summary Stats
  const totalExpected = ledger.reduce((sum, item) => sum + item.amount, 0);
  const totalCollected = ledger
    .filter((item) => item.status === 'PAID')
    .reduce((sum, item) => sum + item.amount, 0);
  const totalPending = totalExpected - totalCollected;

  const filteredLedger = ledger.filter((item) => {
    const matchesSearch =
      item.students?.full_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.students?.parent_phone?.includes(searchQuery);
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    return matchesSearch && matchesStatus;
  });
   // 👇👇 INSERT THE PIN LOCK GATE RIGHT HERE (ABOVE `return (`) 👇👇
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <form onSubmit={handleUnlock} className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm border border-slate-200 text-center">
          <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{settingsForm.agency_name}</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">Enter 4-digit Transporter PIN to unlock</p>
          <input
            type="password"
            maxLength={4}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="••••"
            className="w-full text-center text-2xl tracking-[0.5em] font-bold border border-slate-300 rounded-xl py-3 mb-3 focus:outline-none focus:border-amber-500"
          />
          {pinError && <p className="text-xs text-rose-600 mb-3">{pinError}</p>}
          <button
            type="submit"
            className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold py-3 rounded-xl transition"
          >
            Unlock Dashboard
          </button>
        </form>
      </div>
    );
  }
  // 👆👆 END OF PIN LOCK GATE 👆👆

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="bg-amber-500 text-slate-950 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Bus className="w-7 h-7" />
            <div>
              <h1 className="text-xl font-bold leading-tight">SchoolBus Fee Manager</h1>
              <p className="text-xs font-medium text-slate-800">Transporter Admin Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
              className="bg-white/90 text-sm font-semibold px-3 py-1.5 rounded-lg border border-amber-600"
            >
              <option value="2025-26">FY 2025-26</option>
              <option value="2026-27">FY 2026-27</option>
              <option value="2027-28">FY 2027-28</option>
            </select>

            <select
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="bg-white/90 text-sm font-semibold px-3 py-1.5 rounded-lg border border-amber-600"
            >
              {[
                'April 2026', 'May 2026', 'June 2026', 'July 2026',
                'August 2026', 'September 2026', 'October 2026', 'November 2026',
                'December 2026', 'January 2027', 'February 2027', 'March 2027',
              ].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 flex gap-6">
          <button
            onClick={() => setActiveTab('billing')}
            className={`py-3 text-sm font-semibold border-b-2 flex items-center gap-2 ${
              activeTab === 'billing' ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-500'
            }`}
          >
            <IndianRupee className="w-4 h-4" /> Monthly Billing & Reminders
          </button>
          <button
            onClick={() => setActiveTab('students')}
            className={`py-3 text-sm font-semibold border-b-2 flex items-center gap-2 ${
              activeTab === 'students' ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-500'
            }`}
          >
            <Users className="w-4 h-4" /> Students ({students.length})
          </button>
          <button
            onClick={() => setActiveTab('fleet')}
            className={`py-3 text-sm font-semibold border-b-2 flex items-center gap-2 ${
              activeTab === 'fleet' ? 'border-amber-500 text-amber-600' : 'border-transparent text-slate-500'
            }`}
          >
            <MapPin className="w-4 h-4" /> Buses & Distance Slabs ({buses.length})
          </button>
           <button
            onClick={() => setActiveTab('settings')}
            className={`flex items-center gap-2 py-3 px-1 border-b-2 text-sm font-medium transition ${
              activeTab === 'settings'
                ? 'border-amber-500 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
            Agency Settings
          </button>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 py-6">
        {/* TAB 1: BILLING & REMINDERS */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-5 rounded-xl border shadow-sm">
                <p className="text-xs font-semibold text-slate-500 uppercase">Expected ({billingMonth})</p>
                <p className="text-2xl font-bold mt-1">₹{totalExpected.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-white p-5 rounded-xl border shadow-sm">
                <p className="text-xs font-semibold text-emerald-600 uppercase">Collected</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">₹{totalCollected.toLocaleString('en-IN')}</p>
              </div>
              <div className="bg-white p-5 rounded-xl border shadow-sm">
                <p className="text-xs font-semibold text-rose-600 uppercase">Pending Dues</p>
                <p className="text-2xl font-bold text-rose-600 mt-1">₹{totalPending.toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border shadow-sm flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search student or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 pr-3 py-1.5 text-sm border rounded-lg w-60"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="text-sm border rounded-lg px-3 py-1.5"
                >
                  <option value="ALL">All Status</option>
                  <option value="PENDING">Pending</option>
                  <option value="VERIFYING">Verifying UPI</option>
                  <option value="PAID">Paid</option>
                </select>
              </div>

              <button
                onClick={generateMonthlyBills}
                className="bg-slate-900 text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-slate-800 flex items-center gap-2"
              >
                <Plus className="w-4 h-4" /> Generate {billingMonth} Bills
              </button>
            </div>

            <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-600 uppercase text-xs">
                  <tr>
                    <th className="p-3">Student & Bus</th>
                    <th className="p-3">Parent Contact</th>
                    <th className="p-3">Fee</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Send Reminder</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500">
                        No bills found for {billingMonth}. Add students first, then click &quot;Generate {billingMonth} Bills&quot;.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="p-3">
                          <div className="font-semibold">{item.students?.full_name}</div>
                          <div className="text-xs text-slate-500">
                            {item.students?.school_name} • {item.students?.buses?.bus_number || 'No Bus'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div>{item.students?.parent_name}</div>
                          <div className="text-xs text-slate-500">{item.students?.parent_phone}</div>
                        </td>
                        <td className="p-3 font-bold">₹{item.amount}</td>
                        <td className="p-3">
                          {item.status === 'PAID' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Paid ({item.payment_mode})
                            </span>
                          )}
                          {item.status === 'VERIFYING' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                              <Clock className="w-3.5 h-3.5" /> UTR: {item.upi_ref_number}
                            </span>
                          )}
                          {item.status === 'PENDING' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => sendReminder(item, 'whatsapp')}
                              className="p-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                              title="Send WhatsApp Reminder"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => sendReminder(item, 'sms')}
                              className="p-1.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-lg hover:bg-sky-100"
                              title="Send SMS Fallback"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                        <td className="p-3">
                          {item.status !== 'PAID' ? (
                            <div className="flex gap-1.5">
                              {item.status === 'VERIFYING' && (
                                <button
                                  onClick={() => markAsPaid(item.id, 'UPI')}
                                  className="px-2.5 py-1 bg-emerald-600 text-white text-xs font-semibold rounded hover:bg-emerald-700"
                                >
                                  Approve UPI
                                </button>
                              )}
                              <button
                                onClick={() => markAsPaid(item.id, 'CASH')}
                                className="px-2.5 py-1 bg-slate-200 text-slate-800 text-xs font-semibold rounded hover:bg-slate-300"
                              >
                                Mark Cash Paid
                              </button>
                            </div>
                          ) : (
                            <a
                              href={`/pay/${item.id}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" /> Receipt ({item.receipt_number})
                            </a>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: STUDENTS DIRECTORY */}
        {activeTab === 'students' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleAddStudent} className="bg-white p-5 rounded-xl border shadow-sm space-y-3 h-fit">
              <h2 className="font-bold text-base border-b pb-2">Add New Student</h2>
              <input
                required
                placeholder="Student Full Name"
                value={studentForm.full_name}
                onChange={(e) => setStudentForm({ ...studentForm, full_name: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="School Name"
                  value={studentForm.school_name}
                  onChange={(e) => setStudentForm({ ...studentForm, school_name: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Class & Sec (e.g. 5-B)"
                  value={studentForm.class_section}
                  onChange={(e) => setStudentForm({ ...studentForm, class_section: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={studentForm.blood_group}
                  onChange={(e) => setStudentForm({ ...studentForm, blood_group: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                >
                  {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                    <option key={bg} value={bg}>Blood: {bg}</option>
                  ))}
                </select>
                <select
                  value={studentForm.bus_id}
                  onChange={(e) => setStudentForm({ ...studentForm, bus_id: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Select Bus</option>
                  {buses.map((b) => (
                    <option key={b.id} value={b.id}>{b.bus_number}</option>
                  ))}
                </select>
              </div>
              <select
                value={studentForm.pickup_stop_id}
                onChange={(e) => handlePickupStopChange(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select Pick-up Stop (Auto-sets Fee)</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.stop_name} ({s.distance_km} km - ₹{s.monthly_fee})
                  </option>
                ))}
              </select>
              <select
                value={studentForm.drop_stop_id}
                onChange={(e) => setStudentForm({ ...studentForm, drop_stop_id: e.target.value })}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              >
                <option value="">Select Drop Stop</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>{s.stop_name}</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="Parent Name"
                  value={studentForm.parent_name}
                  onChange={(e) => setStudentForm({ ...studentForm, parent_name: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Parent Mobile (10-digit)"
                  value={studentForm.parent_phone}
                  onChange={(e) => setStudentForm({ ...studentForm, parent_phone: e.target.value })}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500">Monthly Fee (₹)</label>
                <input
                  type="number"
                  required
                  value={studentForm.monthly_fee}
                  onChange={(e) => setStudentForm({ ...studentForm, monthly_fee: Number(e.target.value) })}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-bold"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg hover:bg-amber-400"
              >
                Save Student
              </button>
            </form>

            <div className="lg:col-span-2 space-y-3">
              {students.map((st) => (
                <div key={st.id} className="bg-white p-4 rounded-xl border shadow-sm flex flex-wrap justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-base">{st.full_name}</h3>
                      <span className="px-2 py-0.5 text-xs font-bold bg-rose-100 text-rose-700 rounded">
                        {st.blood_group}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {st.school_name} • Class {st.class_section} • Bus: <strong>{st.buses?.bus_number || 'Unassigned'}</strong>
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Pick-up: {st.pickup?.stop_name || 'N/A'} | Drop: {st.drop?.stop_name || 'N/A'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-base">₹{st.monthly_fee}/mo</p>
                    <p className="text-xs text-slate-500">{st.parent_name} ({st.parent_phone})</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: BUSES & DISTANCE SLABS */}
        {activeTab === 'fleet' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <form onSubmit={handleAddBus} className="bg-white p-5 rounded-xl border shadow-sm space-y-3">
                <h2 className="font-bold text-base border-b pb-2">Add Bus to Fleet</h2>
                <input
                  required
                  placeholder="Bus Number (e.g. MH-14-AB-1234)"
                  value={busForm.bus_number}
                  onChange={(e) => setBusForm({ ...busForm, bus_number: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="Driver Name"
                    value={busForm.driver_name}
                    onChange={(e) => setBusForm({ ...busForm, driver_name: e.target.value })}
                    className="border rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Driver Phone"
                    value={busForm.driver_phone}
                    onChange={(e) => setBusForm({ ...busForm, driver_phone: e.target.value })}
                    className="border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <button type="submit" className="w-full bg-slate-900 text-white font-semibold py-2 rounded-lg text-sm">
                  Add Bus
                </button>
              </form>

              <div className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
                <h3 className="font-bold text-sm text-slate-600">Active Fleet ({buses.length})</h3>
                {buses.map((b) => (
                  <div key={b.id} className="p-3 bg-slate-50 rounded-lg flex justify-between text-sm">
                    <span className="font-bold">{b.bus_number}</span>
                    <span className="text-slate-600">{b.driver_name} ({b.driver_phone})</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <form onSubmit={handleAddStop} className="bg-white p-5 rounded-xl border shadow-sm space-y-3">
                <h2 className="font-bold text-base border-b pb-2">Add Pick-up / Drop Stop & Distance Fee</h2>
                <select
                  value={stopForm.bus_id}
                  onChange={(e) => setStopForm({ ...stopForm, bus_id: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">All Buses / General Zone</option>
                  {buses.map((b) => (
                    <option key={b.id} value={b.id}>{b.bus_number}</option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Stop Name (e.g. Chikhali Chowk)"
                  value={stopForm.stop_name}
                  onChange={(e) => setStopForm({ ...stopForm, stop_name: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Distance from School (km)"
                    value={stopForm.distance_km}
                    onChange={(e) => setStopForm({ ...stopForm, distance_km: e.target.value })}
                    className="border rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="number"
                    placeholder="Monthly Fee (₹)"
                    value={stopForm.monthly_fee}
                    onChange={(e) => setStopForm({ ...stopForm, monthly_fee: e.target.value })}
                    className="border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <button type="submit" className="w-full bg-amber-500 text-slate-950 font-bold py-2 rounded-lg text-sm">
                  Add Stop & Pricing
                </button>
              </form>

              <div className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
                <h3 className="font-bold text-sm text-slate-600">Configured Stops ({stops.length})</h3>
                {stops.map((s) => (
                  <div key={s.id} className="p-3 bg-slate-50 rounded-lg flex justify-between text-sm">
                    <div>
                      <span className="font-semibold">{s.stop_name}</span>
<span className="text-xs text-slate-500 ml-2">({s.distance_km} km)</span>
                    </div>
                    <span className="font-bold text-emerald-700">₹{s.monthly_fee}/mo</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
         {/* TAB 4: AGENCY SETTINGS */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-1">Agency & Payment Settings</h2>
            <p className="text-sm text-slate-500 mb-6">
              Customize your transport agency branding, UPI ID, and Admin PIN. Changes apply immediately to all parent payment links and PDF receipts.
            </p>
            <form onSubmit={saveSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Transport Agency Name</label>
                <input
                  type="text"
                  required
                  value={settingsForm.agency_name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, agency_name: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Transporter UPI ID (with @bank handle)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. rajneesh302@okicici or rajneesh302@ybl"
                  value={settingsForm.upi_id}
                  onChange={(e) => setSettingsForm({ ...settingsForm, upi_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">4-Digit Admin PIN</label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  pattern="\d{4}"
                  value={settingsForm.admin_pin}
                  onChange={(e) => setSettingsForm({ ...settingsForm, admin_pin: e.target.value.replace(/\D/g, '') })}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-6 py-2.5 rounded-xl text-sm transition"
              >
                {savingSettings ? 'Saving...' : 'Save Agency Settings'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}