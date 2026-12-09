'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Download,
  RefreshCw,
  IndianRupee,
  Calendar,
  TrendingUp,
  Clock,
  PhoneCall,
  Wallet,
  Eye,
  X,
  CheckCircle2,
  XCircle,
  Loader2,
  Star,
  ChevronLeft,
  ChevronRight,
  Video,
  MessageSquare,
} from 'lucide-react';
import AppImage from '@/components/ui/AppImage';
import { useCurrency } from '@/lib/CurrencyContext';
import { toast } from 'sonner';

interface DaySeriesPoint {
  dateKey: string;
  label: string;
  earnings: number;
  calls: number;
  minutes: number;
}

interface MonthSeriesPoint {
  monthKey: string;
  label: string;
  earnings: number;
  calls: number;
  minutes: number;
}

interface ConsultationLedgerRow {
  id: string;
  customerName: string;
  customerPhone?: string;
  type: string;
  status: string;
  durationMinutes: number;
  ratePerMinINR: number;
  earnedINR: number;
  date: string;
}

interface PayoutRequestRow {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  updatedAt?: string;
  note?: string;
}

export interface AstrologerEarningsRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  tokenNumber: string | number;
  avatar: string;
  specialty: string;
  ratePerMinINR: number;
  rating: number;
  reviewsCount: number;
  status: string;
  isOnline: boolean;
  isActive: boolean;
  isSuspended: boolean;
  isFullTimeApproved: boolean;
  dailyEarnings: number;
  dailyCalls: number;
  dailyMinutes: number;
  yesterdayEarnings: number;
  weeklyEarnings: number;
  weeklyCalls: number;
  weeklyMinutes: number;
  prevWeeklyEarnings: number;
  monthlyEarnings: number;
  monthlyCalls: number;
  monthlyMinutes: number;
  prevMonthlyEarnings: number;
  allTimeEarnings: number;
  completedCalls: number;
  totalMinutes: number;
  missedOrCancelledCalls: number;
  voiceCalls: number;
  videoCalls: number;
  chatCalls: number;
  avgRevenuePerCall: number;
  totalPaidOut: number;
  pendingPayoutAmount: number;
  pendingPayoutCount: number;
  availableBalance: number;
  lastCallAt: string;
  last7Days: DaySeriesPoint[];
  monthlyHistory: MonthSeriesPoint[];
  recentConsultations: ConsultationLedgerRow[];
  payouts: PayoutRequestRow[];
}

interface EarningsSummary {
  totalAstrologers: number;
  activeAstrologers: number;
  onlineAstrologers: number;
  dailyEarnings: number;
  dailyCalls: number;
  dailyMinutes: number;
  weeklyEarnings: number;
  weeklyCalls: number;
  weeklyMinutes: number;
  monthlyEarnings: number;
  monthlyCalls: number;
  monthlyMinutes: number;
  allTimeEarnings: number;
  totalCompletedCalls: number;
  totalMinutes: number;
  totalPaidOut: number;
  pendingPayoutAmount: number;
  pendingPayoutCount: number;
  totalAvailableBalance: number;
  exchangeRateINRtoUSD: number;
  generatedAt: string;
}

type SortKey =
  | 'monthly'
  | 'daily'
  | 'weekly'
  | 'allTime'
  | 'calls'
  | 'pendingPayout'
  | 'name';

const PAGE_SIZE = 12;

export default function AdminAstrologerEarningsTracker() {
  const { formatPrice, currencyCode, setCurrencyCode } = useCurrency();
  const [astrologers, setAstrologers] = useState<AstrologerEarningsRow[]>([]);
  const [summary, setSummary] = useState<EarningsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('monthly');
  const [page, setPage] = useState(1);

  const [selectedAst, setSelectedAst] = useState<AstrologerEarningsRow | null>(null);
  const [updatingPayoutId, setUpdatingPayoutId] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchData = async (silent = false) => {
    try {
      if (!silent) setRefreshing(true);
      const res = await fetch('/api/admin/astrologer-earnings', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load astrologer earnings');
      }
      setAstrologers(data.astrologers || []);
      setSummary(data.summary || null);
      if (selectedAst) {
        const refreshedSelected = (data.astrologers || []).find(
          (a: AstrologerEarningsRow) => a.id === selectedAst.id
        );
        if (refreshedSelected) setSelectedAst(refreshedSelected);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Could not fetch astrologer earnings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData(true);
  }, []);

  const formatDual = (inrAmount: number) => {
    const rate = summary?.exchangeRateINRtoUSD || 0.012;
    const inrText = `₹${Math.round(inrAmount).toLocaleString('en-IN')}`;
    const usdText = `$${(inrAmount * rate).toFixed(2)}`;
    return currencyCode === 'USD'
      ? { primary: usdText, secondary: inrText }
      : { primary: inrText, secondary: usdText };
  };

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = astrologers.filter((a) => {
      const matchesSearch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        String(a.tokenNumber).toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (statusFilter === 'online') return a.isOnline;
      if (statusFilter === 'active') return a.isActive && !a.isSuspended;
      if (statusFilter === 'full_time') return a.isFullTimeApproved && !a.isSuspended;
      if (statusFilter === 'probation') return a.status === 'probation';
      if (statusFilter === 'suspended') return a.isSuspended || !a.isActive;
      if (statusFilter === 'has_earnings') return a.allTimeEarnings > 0;
      if (statusFilter === 'pending_payout') return a.pendingPayoutCount > 0;
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'daily') return b.dailyEarnings - a.dailyEarnings || b.allTimeEarnings - a.allTimeEarnings;
      if (sortBy === 'weekly') return b.weeklyEarnings - a.weeklyEarnings || b.allTimeEarnings - a.allTimeEarnings;
      if (sortBy === 'allTime') return b.allTimeEarnings - a.allTimeEarnings || b.completedCalls - a.completedCalls;
      if (sortBy === 'calls') return b.completedCalls - a.completedCalls || b.allTimeEarnings - a.allTimeEarnings;
      if (sortBy === 'pendingPayout') return b.pendingPayoutAmount - a.pendingPayoutAmount || b.availableBalance - a.availableBalance;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.monthlyEarnings - a.monthlyEarnings || b.allTimeEarnings - a.allTimeEarnings;
    });
  }, [astrologers, search, statusFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));
  const paginatedRows = filteredAndSorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleExportCSV = () => {
    const headers = [
      'Astrologer ID',
      'Token',
      'Name',
      'Phone',
      'Email',
      'Status',
      'Rate (INR/min)',
      'Today Earnings (INR)',
      'Today Calls',
      'Today Minutes',
      'Weekly Earnings (INR)',
      'Weekly Calls',
      'Weekly Minutes',
      'Monthly Earnings (INR)',
      'Monthly Calls',
      'Monthly Minutes',
      'All-Time Earnings (INR)',
      'Completed Calls',
      'Missed/Cancelled Calls',
      'Total Minutes',
      'Paid Out (INR)',
      'Pending Payouts (INR)',
      'Available Balance (INR)',
      'Last Call At',
    ];

    const escapeCell = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;

    const lines = [
      headers.map(escapeCell).join(','),
      ...filteredAndSorted.map((a) =>
        [
          a.id,
          a.tokenNumber,
          a.name,
          a.phone,
          a.email,
          a.isSuspended ? 'Suspended' : a.isOnline ? 'Online' : a.isActive ? a.status : 'Inactive',
          a.ratePerMinINR,
          a.dailyEarnings,
          a.dailyCalls,
          a.dailyMinutes,
          a.weeklyEarnings,
          a.weeklyCalls,
          a.weeklyMinutes,
          a.monthlyEarnings,
          a.monthlyCalls,
          a.monthlyMinutes,
          a.allTimeEarnings,
          a.completedCalls,
          a.missedOrCancelledCalls,
          a.totalMinutes,
          a.totalPaidOut,
          a.pendingPayoutAmount,
          a.availableBalance,
          a.lastCallAt || 'Never',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `astrologer-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredAndSorted.length} astrologer earning records`);
  };

  const handleUpdatePayout = async (payoutId: string, status: 'paid' | 'rejected') => {
    try {
      setUpdatingPayoutId(payoutId);
      const res = await fetch('/api/admin/astrologer-earnings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payoutId, status }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Update failed');
      }
      toast.success(status === 'paid' ? 'Payout marked as paid' : 'Payout request rejected');
      await fetchData(true);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update payout request');
    } finally {
      setUpdatingPayoutId(null);
    }
  };

  if (loading) {
    return (
      <div className="bg-card border border-border rounded-2xl p-12 flex flex-col items-center justify-center gap-3">
        <Loader2 className="animate-spin text-accent" size={32} />
        <p className="text-sm text-muted-foreground">Calculating human astrologer daily, weekly & monthly earnings...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-card border border-border rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
              <IndianRupee size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Human Astrologer Earnings & Payout Tracker
              </h2>
              <p className="text-xs text-muted-foreground">
                Real-time Daily (Today IST), Weekly (7-Day), Monthly, and All-Time consultation revenue across all {summary?.totalAstrologers || 0} human astrologers.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCurrencyCode(currencyCode === 'USD' ? 'INR' : 'USD')}
            className="px-3 py-2 rounded-xl border border-border bg-muted/40 hover:border-accent/60 text-xs font-bold text-foreground transition-all"
            title="Switch primary display currency (INR / USD)"
          >
            Display: {currencyCode === 'USD' ? 'USD ($)' : 'INR (₹)'}
          </button>
          <button
            onClick={() => fetchData(false)}
            disabled={refreshing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-background hover:border-accent/50 text-xs font-semibold text-foreground transition-all"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin text-accent' : ''} />
            Refresh
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-accent text-accent-foreground hover:opacity-90 text-xs font-bold transition-all shadow-xs"
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Earned Today (Daily)</span>
              <Clock size={15} className="text-emerald-500" />
            </div>
            <p className="text-2xl font-bold text-foreground mt-2">
              {formatDual(summary.dailyEarnings).primary}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
              <span>{formatDual(summary.dailyEarnings).secondary}</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {summary.dailyCalls} calls · {summary.dailyMinutes}m
              </span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Earned This Week (7D)</span>
              <TrendingUp size={15} className="text-blue-500" />
            </div>
            <p className="text-2xl font-bold text-foreground mt-2">
              {formatDual(summary.weeklyEarnings).primary}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
              <span>{formatDual(summary.weeklyEarnings).secondary}</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400">
                {summary.weeklyCalls} calls · {summary.weeklyMinutes}m
              </span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Earned This Month</span>
              <Calendar size={15} className="text-amber-500" />
            </div>
            <p className="text-2xl font-bold text-foreground mt-2">
              {formatDual(summary.monthlyEarnings).primary}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
              <span>{formatDual(summary.monthlyEarnings).secondary}</span>
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                {summary.monthlyCalls} calls · {summary.monthlyMinutes}m
              </span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>All-Time Revenue</span>
              <PhoneCall size={15} className="text-accent" />
            </div>
            <p className="text-2xl font-bold text-foreground mt-2">
              {formatDual(summary.allTimeEarnings).primary}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
              <span>{formatDual(summary.allTimeEarnings).secondary}</span>
              <span className="font-semibold text-foreground">
                {summary.totalCompletedCalls} calls · {summary.totalMinutes}m
              </span>
            </div>
          </div>

          <div className="bg-card border border-border rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
              <span>Payable / Withdrawals</span>
              <Wallet size={15} className="text-purple-500" />
            </div>
            <p className="text-2xl font-bold text-foreground mt-2">
              {formatDual(summary.totalAvailableBalance).primary}
            </p>
            <div className="flex items-center justify-between mt-1.5 text-[11px] text-muted-foreground">
              <span>Paid: {formatDual(summary.totalPaidOut).primary}</span>
              <span
                className={`font-semibold ${
                  summary.pendingPayoutCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground'
                }`}
              >
                {summary.pendingPayoutCount} pending ({formatDual(summary.pendingPayoutAmount).primary})
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Search, Filters & Sort */}
      <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search astrologer name, phone, email, token, city..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-muted/40 border border-border text-sm text-foreground focus:outline-none focus:border-accent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-muted/40 border border-border text-xs font-semibold text-foreground focus:outline-none focus:border-accent"
            >
              <option value="all">All Astrologers ({astrologers.length})</option>
              <option value="has_earnings">With Earnings Only</option>
              <option value="online">Online Now ({summary?.onlineAstrologers || 0})</option>
              <option value="active">Active ({summary?.activeAstrologers || 0})</option>
              <option value="full_time">Full-Time Verified</option>
              <option value="probation">Probation</option>
              <option value="pending_payout">Pending Payout Requests ({summary?.pendingPayoutCount || 0})</option>
              <option value="suspended">Suspended / Inactive</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-3 py-2 rounded-xl bg-muted/40 border border-border text-xs font-semibold text-foreground focus:outline-none focus:border-accent"
            >
              <option value="monthly">Sort: Highest Monthly</option>
              <option value="daily">Sort: Highest Today</option>
              <option value="weekly">Sort: Highest Weekly</option>
              <option value="allTime">Sort: Highest All-Time</option>
              <option value="calls">Sort: Most Completed Calls</option>
              <option value="pendingPayout">Sort: Pending Payouts</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Astrologers Earnings Table */}
      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3.5">Astrologer</th>
                <th className="px-3 py-3.5">Rate</th>
                <th className="px-3 py-3.5 text-right">Today (Daily)</th>
                <th className="px-3 py-3.5 text-right">Weekly (7D)</th>
                <th className="px-3 py-3.5 text-right">Monthly</th>
                <th className="px-3 py-3.5 text-right">All-Time</th>
                <th className="px-3 py-3.5 text-right">Balance / Payouts</th>
                <th className="px-4 py-3.5 text-right">Ledger</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-muted-foreground">
                    No human astrologers match your current filters.
                  </td>
                </tr>
              ) : (
                paginatedRows.map((ast) => {
                  const rateUsd = (
                    ast.ratePerMinINR * (summary?.exchangeRateINRtoUSD || 0.012)
                  ).toFixed(2);
                  return (
                    <tr
                      key={ast.id}
                      className="hover:bg-muted/25 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <AppImage
                            src={ast.avatar}
                            alt={ast.name}
                            width={38}
                            height={38}
                            className="w-9 h-9 rounded-full object-cover border border-border shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-foreground truncate max-w-[150px]">
                                {ast.name}
                              </span>
                              {ast.isOnline && (
                                <span
                                  className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                                  title="Online"
                                />
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground truncate max-w-[190px]">
                              #{ast.tokenNumber} · {ast.city}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                  ast.isSuspended
                                    ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    : ast.isFullTimeApproved
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : ast.status === 'probation'
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                    : 'bg-muted text-muted-foreground'
                                }`}
                              >
                                {ast.isSuspended
                                  ? 'Suspended'
                                  : ast.isFullTimeApproved
                                  ? 'Full-Time'
                                  : ast.status || 'Active'}
                              </span>
                              <span className="text-[10px] text-amber-500 font-semibold flex items-center gap-0.5">
                                <Star size={10} fill="currentColor" /> {ast.rating.toFixed(1)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-foreground">
                          {formatPrice(ast.ratePerMinINR)}/m
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          ₹{ast.ratePerMinINR} · ${rateUsd}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatDual(ast.dailyEarnings).primary}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {ast.dailyCalls} calls · {ast.dailyMinutes}m
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-foreground tabular-nums">
                          {formatDual(ast.weeklyEarnings).primary}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {ast.weeklyCalls} calls · {ast.weeklyMinutes}m
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-foreground tabular-nums">
                          {formatDual(ast.monthlyEarnings).primary}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {ast.monthlyCalls} calls · {ast.monthlyMinutes}m
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-foreground tabular-nums">
                          {formatDual(ast.allTimeEarnings).primary}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {ast.completedCalls} calls · {ast.totalMinutes}m
                          {ast.missedOrCancelledCalls > 0
                            ? ` · ${ast.missedOrCancelledCalls} missed`
                            : ''}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="font-bold text-foreground tabular-nums">
                          {formatDual(ast.availableBalance).primary}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Paid: {formatDual(ast.totalPaidOut).primary}
                        </div>
                        {ast.pendingPayoutCount > 0 && (
                          <span className="inline-block mt-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">
                            {ast.pendingPayoutCount} req ({formatDual(ast.pendingPayoutAmount).primary})
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => setSelectedAst(ast)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent/15 hover:bg-accent hover:text-accent-foreground text-accent text-xs font-bold transition-all"
                        >
                          <Eye size={13} /> Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {(page - 1) * PAGE_SIZE + 1}–
              {Math.min(page * PAGE_SIZE, filteredAndSorted.length)} of{' '}
              {filteredAndSorted.length} astrologers
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-1.5 rounded-lg border border-border disabled:opacity-40 hover:border-accent"
              >
                <ChevronLeft size={14} />
              </button>
              <span className="px-2 font-semibold text-foreground">
                Page {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-1.5 rounded-lg border border-border disabled:opacity-40 hover:border-accent"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Astrologer Ledger Detail Modal */}
      {mounted &&
        selectedAst &&
        createPortal(
          <div className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-card border border-border rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4 bg-muted/30">
                <div className="flex items-center gap-3 min-w-0">
                  <AppImage
                    src={selectedAst.avatar}
                    alt={selectedAst.name}
                    width={44}
                    height={44}
                    className="w-11 h-11 rounded-full object-cover border border-border"
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-foreground truncate">
                      {selectedAst.name} — Earnings & Activity Ledger
                    </h3>
                    <p className="text-xs text-muted-foreground truncate">
                      #{selectedAst.tokenNumber} · {selectedAst.phone || selectedAst.email || selectedAst.city} · Rate: ₹
                      {selectedAst.ratePerMinINR}/min (${(selectedAst.ratePerMinINR * (summary?.exchangeRateINRtoUSD || 0.012)).toFixed(2)}/min)
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedAst(null)}
                  className="p-2 rounded-xl hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6">
                {/* Period Breakdown Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                    <p className="text-[11px] text-muted-foreground font-semibold">Today (IST)</p>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatDual(selectedAst.dailyEarnings).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedAst.dailyCalls} calls · {selectedAst.dailyMinutes}m
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                    <p className="text-[11px] text-muted-foreground font-semibold">Yesterday</p>
                    <p className="text-lg font-bold text-foreground mt-1">
                      {formatDual(selectedAst.yesterdayEarnings).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDual(selectedAst.yesterdayEarnings).secondary}
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                    <p className="text-[11px] text-muted-foreground font-semibold">Last 7 Days</p>
                    <p className="text-lg font-bold text-foreground mt-1">
                      {formatDual(selectedAst.weeklyEarnings).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedAst.weeklyCalls} calls · {selectedAst.weeklyMinutes}m
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                    <p className="text-[11px] text-muted-foreground font-semibold">This Month</p>
                    <p className="text-lg font-bold text-foreground mt-1">
                      {formatDual(selectedAst.monthlyEarnings).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedAst.monthlyCalls} calls · {selectedAst.monthlyMinutes}m
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-muted/30 border border-border">
                    <p className="text-[11px] text-muted-foreground font-semibold">All-Time</p>
                    <p className="text-lg font-bold text-foreground mt-1">
                      {formatDual(selectedAst.allTimeEarnings).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {selectedAst.completedCalls} calls · Avg {formatDual(selectedAst.avgRevenuePerCall).primary}
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-accent/10 border border-accent/30">
                    <p className="text-[11px] text-accent font-bold">Available Balance</p>
                    <p className="text-lg font-bold text-foreground mt-1">
                      {formatDual(selectedAst.availableBalance).primary}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Paid: {formatDual(selectedAst.totalPaidOut).primary}
                    </p>
                  </div>
                </div>

                {/* Channel Mix & 7-Day Daily Chart */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl border border-border bg-background/50">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                      Last 7 Days Daily Earnings (IST)
                    </h4>
                    <div className="space-y-2">
                      {(() => {
                        const maxDay = Math.max(1, ...selectedAst.last7Days.map((d) => d.earnings));
                        return selectedAst.last7Days.map((d) => (
                          <div key={d.dateKey} className="flex items-center gap-2 text-xs">
                            <span className="w-14 text-muted-foreground font-medium shrink-0">
                              {d.label}
                            </span>
                            <div className="flex-1 h-2.5 rounded-full bg-muted overflow-hidden">
                              <div
                                className="h-full bg-accent rounded-full transition-all"
                                style={{ width: `${Math.round((d.earnings / maxDay) * 100)}%` }}
                              />
                            </div>
                            <span className="w-24 text-right font-semibold text-foreground tabular-nums">
                              {formatDual(d.earnings).primary} ({d.calls})
                            </span>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl border border-border bg-background/50 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Last 6 Months Revenue Trend & Channel Split
                    </h4>
                    <div className="flex items-center gap-3 text-xs pb-2 border-b border-border/60">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/60">
                        <PhoneCall size={12} /> Voice: <b>{selectedAst.voiceCalls}</b>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/60">
                        <Video size={12} /> Video: <b>{selectedAst.videoCalls}</b>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/60">
                        <MessageSquare size={12} /> Chat: <b>{selectedAst.chatCalls}</b>
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {selectedAst.monthlyHistory.map((m) => (
                        <div key={m.monthKey} className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground font-medium">{m.label}</span>
                          <span className="font-semibold text-foreground tabular-nums">
                            {formatDual(m.earnings).primary} · {m.calls} calls · {m.minutes}m
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Withdrawal / Payout Requests */}
                {selectedAst.payouts.length > 0 && (
                  <div className="rounded-2xl border border-border overflow-hidden">
                    <div className="px-4 py-3 bg-muted/30 border-b border-border">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Withdrawal & Payout Requests ({selectedAst.payouts.length})
                      </h4>
                    </div>
                    <div className="divide-y divide-border/60">
                      {selectedAst.payouts.map((p) => (
                        <div
                          key={p.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div>
                            <span className="font-bold text-foreground">
                              {formatDual(p.amount).primary}
                            </span>{' '}
                            <span className="text-muted-foreground">
                              ({formatDual(p.amount).secondary}) · Requested{' '}
                              {p.createdAt ? new Date(p.createdAt).toLocaleString('en-IN') : 'N/A'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                                ['paid', 'approved', 'completed'].includes(p.status)
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : p.status === 'rejected'
                                  ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.status === 'pending' && (
                              <>
                                <button
                                  onClick={() => handleUpdatePayout(p.id, 'paid')}
                                  disabled={updatingPayoutId === p.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 size={12} /> Mark Paid
                                </button>
                                <button
                                  onClick={() => handleUpdatePayout(p.id, 'rejected')}
                                  disabled={updatingPayoutId === p.id}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700 disabled:opacity-50"
                                >
                                  <XCircle size={12} /> Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recent Consultations Ledger */}
                <div className="rounded-2xl border border-border overflow-hidden">
                  <div className="px-4 py-3 bg-muted/30 border-b border-border flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Completed Consultations Ledger (Latest {selectedAst.recentConsultations.length})
                    </h4>
                    <span className="text-[11px] text-muted-foreground">
                      Total Completed: {selectedAst.completedCalls} · Missed/Cancelled:{' '}
                      {selectedAst.missedOrCancelledCalls}
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-64">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/20 border-b border-border text-muted-foreground">
                        <tr>
                          <th className="text-left px-4 py-2.5">Customer</th>
                          <th className="text-left px-3 py-2.5">Type</th>
                          <th className="text-left px-3 py-2.5">Date</th>
                          <th className="text-right px-3 py-2.5">Duration</th>
                          <th className="text-right px-4 py-2.5">Earned</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {selectedAst.recentConsultations.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                              No completed consultations recorded yet.
                            </td>
                          </tr>
                        ) : (
                          selectedAst.recentConsultations.map((c) => (
                            <tr key={c.id} className="hover:bg-muted/20">
                              <td className="px-4 py-2.5 font-semibold text-foreground">
                                {c.customerName}
                              </td>
                              <td className="px-3 py-2.5 text-muted-foreground">{c.type}</td>
                              <td className="px-3 py-2.5 text-muted-foreground">
                                {c.date
                                  ? new Date(c.date).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : '—'}
                              </td>
                              <td className="px-3 py-2.5 text-right text-muted-foreground">
                                {c.durationMinutes} min (@ ₹{c.ratePerMinINR}/m)
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                +{formatDual(c.earnedINR).primary}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
