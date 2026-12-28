import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, Cell,
} from 'recharts'
import { Download } from 'lucide-react'
import toast from 'react-hot-toast'
import { reportsApi } from '@/api/reports'
import { exportToExcel } from '@/utils/exportExcel'
import Card, { CardHeader } from '@/components/ui/Card'
import StatCard from '@/components/ui/StatCard'
import StatusBadge from '@/components/ui/StatusBadge'
import { PageLoader, TableSkeleton } from '@/components/ui/LoadingSpinner'
import Pagination from '@/components/ui/Pagination'
import EmptyState from '@/components/ui/EmptyState'
import { formatCurrency, formatNumber, formatDateTime } from '@/utils/format'
import useAuthStore from '@/store/authStore'
import { useIsReady } from '@/hooks/useIsReady'

const COLORS = ['#2563EB', '#16A34A', '#D97706', '#DC2626', '#0891B2', '#7C3AED']

const WALLET_TYPE_COLOR = {
  CREDIT: 'text-[#16A34A]',
  DEBIT: 'text-[#DC2626]',
  REFUND: 'text-[#0891B2]',
  REVERSAL: 'text-[#D97706]',
  COMMISSION: 'text-[#7C3AED]',
  SETTLEMENT: 'text-[#475569]',
  PENALTY: 'text-[#DC2626]',
  ADJUSTMENT: 'text-[#D97706]',
}

const ADMIN_TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'recharge', label: 'Recharge' },
  { key: 'wallet', label: 'Wallet' },
  { key: 'commission', label: 'Commission' },
]

const RETAILER_TABS = [
  { key: 'recharge', label: 'My Recharge' },
  { key: 'wallet', label: 'My Wallet' },
]

export default function Reports() {
  const { isAdmin } = useAuthStore()
  const admin = isAdmin()
  const ready = useIsReady()
  const [tab, setTab] = useState('overview')
  const [rechargePage, setRechargePage] = useState(1)
  const [walletPage, setWalletPage] = useState(1)
  const [retailerTab, setRetailerTab] = useState('recharge')
  const [myRechargePage, setMyRechargePage] = useState(1)
  const [myWalletPage, setMyWalletPage] = useState(1)
  const [myRechargeStatus, setMyRechargeStatus] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [exporting, setExporting] = useState(false)
  const [limit, setLimit] = useState(20)

  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
  })

  const cleanDateRange = {
    ...(dateRange.startDate ? { startDate: dateRange.startDate } : {}),
    ...(dateRange.endDate ? { endDate: dateRange.endDate } : {}),
  }

  const handleExport = async (type) => {
    setExporting(true)
    try {
      let res
      const params = { ...cleanDateRange, limit: 100000, isExport: true }
      if (type === 'recharge' && statusFilter) params.status = statusFilter
      if (type === 'my-recharge' && myRechargeStatus) params.status = myRechargeStatus

      if (type === 'recharge') res = await reportsApi.exportRechargeReport(params)
      else if (type === 'wallet') res = await reportsApi.exportWalletReport(params)
      else if (type === 'my-recharge') res = await reportsApi.exportMyRechargeReport(params)
      else if (type === 'my-wallet') res = await reportsApi.exportMyWalletReport(params)
      else if (type === 'commission') res = await reportsApi.getCommissionReport(cleanDateRange)

      const items = res.data?.data?.items || res.data?.data?.report || res.data?.data || []
      if (!items.length) { toast.error('No data to export'); return }

      let rows = []
      if (type === 'recharge' || type === 'my-recharge') {
        const headers = type === 'recharge'
          ? ['Txn ID', 'Provider Txn ID', 'Retailer', 'Mobile', 'Operator', 'Circle', 'Amount', 'Commission', 'Status', 'Date']
          : ['Txn ID', 'Provider Txn ID', 'Mobile', 'Operator', 'Circle', 'Amount', 'Commission', 'Status', 'Date']
        rows = [headers, ...items.map((t) => {
          const earnedCommission = t.status === 'SUCCESS' ? (t.commission || 0) : 0
          return type === 'recharge'
            ? [t.txnId, t.providerTxnId || '', t.user?.name || '', t.mobileNumber, t.operator?.name || '', t.circle?.name || '', t.amount, earnedCommission, t.status, formatDateTime(t.createdAt)]
            : [t.txnId, t.providerTxnId || '', t.mobileNumber, t.operator?.name || '', t.circle?.name || '', t.amount, earnedCommission, t.status, formatDateTime(t.createdAt)]
        })]
      } else if (type === 'commission') {
        const headers = ['Retailer Name', 'Phone', 'Role', 'Transactions', 'Total Amount', 'Total Commission']
        rows = [headers, ...items.map((row) => [
          row.retailer?.name || row.user?.name || row.name || '—',
          row.retailer?.phone || row.user?.phone || row.phone || '—',
          row.user?.role || 'retailer',
          row.totalTransactions ?? row.transactionCount ?? 0,
          row.totalAmount || 0,
          row.totalCommission || 0,
        ])]
      } else {
        const headers = type === 'wallet'
          ? ['User', 'Phone', 'Type', 'Amount', 'Balance Before', 'Balance After', 'Description', 'Date']
          : ['Txn ID', 'Type', 'Amount', 'Balance Before', 'Balance After', 'Description', 'Date']
        rows = [headers, ...items.map((t) => type === 'wallet'
          ? [t.user?.name || '', t.user?.phone || '', t.type, t.amount, t.balanceBefore, t.balanceAfter, t.description || '', formatDateTime(t.createdAt)]
          : [t.txnId, t.type, t.amount, t.balanceBefore, t.balanceAfter, t.description || '', formatDateTime(t.createdAt)]
        )]
      }

      const filename = `rechpays_${type}_${dateRange.startDate || 'all'}_to_${dateRange.endDate || 'time'}.xlsx`
      exportToExcel(rows, filename)
      toast.success(`Exported ${items.length} records`)
    } catch (err) {
      console.error('[Export Error]', err);
      toast.error('Export failed. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  const LimitSelector = () => (
    <div className="flex items-center gap-1.5 text-xs text-[#475569]">
      <span className="text-[#94A3B8] font-medium hidden sm:inline">Show:</span>
      <select
        value={limit}
        onChange={(e) => {
          const newLimit = Number(e.target.value)
          setLimit(newLimit)
          setRechargePage(1)
          setWalletPage(1)
          setMyRechargePage(1)
          setMyWalletPage(1)
        }}
        className="text-xs font-medium border border-[#E2E8F0] bg-white rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#2563EB] text-[#0F172A]"
      >
        <option value={10}>10 / page</option>
        <option value={20}>20 / page</option>
        <option value={50}>50 / page</option>
        <option value={100}>100 / page</option>
        <option value={200}>200 / page</option>
        <option value={500}>500 / page</option>
        <option value={1000}>1,000 / page</option>
      </select>
    </div>
  )

  const ExportButton = ({ type, label = 'Export Excel' }) => (
    <button
      type="button"
      onClick={() => handleExport(type)}
      disabled={exporting}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-medium hover:bg-[#15803D] transition-colors disabled:opacity-60"
    >
      <Download size={13} />
      {exporting ? 'Exporting…' : label}
    </button>
  )

  const { data: salesReport, isLoading: salesLoading } = useQuery({
    queryKey: ['reports', 'sales', cleanDateRange],
    queryFn: () => reportsApi.getSalesReport(cleanDateRange),
    select: (r) => r.data.data,
    enabled: ready && admin,
  })

  const { data: salesByDay } = useQuery({
    queryKey: ['reports', 'sales-by-day', cleanDateRange],
    queryFn: () => reportsApi.getSalesByDay(cleanDateRange),
    select: (r) => {
      const d = r.data.data
      if (Array.isArray(d?.report)) return d.report
      if (Array.isArray(d)) return d
      if (Array.isArray(d?.items)) return d.items
      return []
    },
    enabled: ready && admin && tab === 'overview',
  })

  const { data: salesByOperator } = useQuery({
    queryKey: ['reports', 'sales-by-operator', cleanDateRange],
    queryFn: () => reportsApi.getSalesByOperator(cleanDateRange),
    select: (r) => {
      const d = r.data.data
      if (Array.isArray(d?.report)) return d.report
      if (Array.isArray(d)) return d
      if (Array.isArray(d?.items)) return d.items
      return []
    },
    enabled: ready && admin && tab === 'overview',
  })

  const { data: rechargeReport, isLoading: rechargeLoading } = useQuery({
    queryKey: ['reports', 'recharge-admin', { page: rechargePage, limit, status: statusFilter, ...cleanDateRange }],
    queryFn: () =>
      reportsApi.getRechargeReport({
        page: rechargePage,
        limit,
        ...cleanDateRange,
        ...(statusFilter && { status: statusFilter }),
      }),
    select: (r) => r.data.data,
    enabled: ready && admin && tab === 'recharge',
  })

  const { data: walletReport, isLoading: walletLoading } = useQuery({
    queryKey: ['reports', 'wallet-admin', { page: walletPage, limit, ...cleanDateRange }],
    queryFn: () =>
      reportsApi.getWalletReport({ page: walletPage, limit, ...cleanDateRange }),
    select: (r) => r.data.data,
    enabled: ready && admin && tab === 'wallet',
  })

  const { data: commissionReport, isLoading: commissionLoading } = useQuery({
    queryKey: ['reports', 'commission', cleanDateRange],
    queryFn: () => reportsApi.getCommissionReport(cleanDateRange),
    select: (r) => {
      const d = r.data.data
      if (Array.isArray(d?.report)) return d.report
      if (Array.isArray(d)) return d
      if (Array.isArray(d?.items)) return d.items
      return []
    },
    enabled: ready && admin && tab === 'commission',
  })

  const { data: myRechargeReport, isLoading: myRechargeLoading } = useQuery({
    queryKey: ['reports', 'recharge-my', { page: myRechargePage, limit, status: myRechargeStatus, ...cleanDateRange }],
    queryFn: () =>
      reportsApi.getMyRechargeReport({
        page: myRechargePage,
        limit,
        ...cleanDateRange,
        ...(myRechargeStatus && { status: myRechargeStatus }),
      }),
    select: (r) => r.data.data,
    enabled: ready && !admin,
  })

  const { data: myWalletReport, isLoading: myWalletLoading } = useQuery({
    queryKey: ['reports', 'wallet-my', { page: myWalletPage, limit, ...cleanDateRange }],
    queryFn: () =>
      reportsApi.getMyWalletReport({
        page: myWalletPage,
        limit,
        ...cleanDateRange,
      }),
    select: (r) => r.data.data,
    enabled: ready && !admin,
  })

  if (admin && salesLoading) return <PageLoader />

  const summary = salesReport?.summary || {}

  const getTodayStr = () => new Date().toISOString().slice(0, 10)
  const getDaysAgoStr = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  const getMonthStartStr = () => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10)
  }

  const presets = [
    { label: 'All Time', range: { startDate: '', endDate: '' } },
    { label: 'Today', range: { startDate: getTodayStr(), endDate: getTodayStr() } },
    { label: 'This Month', range: { startDate: getMonthStartStr(), endDate: getTodayStr() } },
    { label: 'Last 30 Days', range: { startDate: getDaysAgoStr(30), endDate: getTodayStr() } },
  ]

  const isPresetActive = (p) =>
    p.range.startDate === dateRange.startDate && p.range.endDate === dateRange.endDate

  const DateRangePicker = (
    <div className="flex items-center gap-2 flex-wrap">
      <div className="flex bg-[#F1F5F9] p-0.5 rounded-lg border border-[#E2E8F0]">
        {presets.map((p) => {
          const active = isPresetActive(p)
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setDateRange(p.range)
                setRechargePage(1)
                setWalletPage(1)
                setMyRechargePage(1)
                setMyWalletPage(1)
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all ${
                active
                  ? 'bg-white text-[#2563EB] shadow-sm font-semibold'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {p.label}
            </button>
          )
        })}
      </div>
      <div className="flex items-center gap-1.5 bg-white border border-[#E2E8F0] px-2.5 py-1 rounded-lg">
        <input
          type="date"
          value={dateRange.startDate}
          onChange={(e) => {
            setDateRange((p) => ({ ...p, startDate: e.target.value }))
            setRechargePage(1)
            setWalletPage(1)
          }}
          className="text-xs text-[#0F172A] focus:outline-none"
        />
        <span className="text-[#94A3B8] text-xs">to</span>
        <input
          type="date"
          value={dateRange.endDate}
          onChange={(e) => {
            setDateRange((p) => ({ ...p, endDate: e.target.value }))
            setRechargePage(1)
            setWalletPage(1)
          }}
          className="text-xs text-[#0F172A] focus:outline-none"
        />
      </div>
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Reports</h1>
          <p className="text-sm text-[#94A3B8] mt-0.5">Analytics and performance metrics</p>
        </div>
        {DateRangePicker}
      </div>

      {admin ? (
        <>
          <div className="flex gap-1 bg-[#F1F5F9] p-1 rounded-lg w-fit">
            {ADMIN_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  tab === t.key
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#475569]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  title="Total Sales"
                  value={formatCurrency(summary.totalAmount)}
                  icon={<span className="text-base font-bold">₹</span>}
                  iconBg="bg-[#DCFCE7]"
                  iconColor="text-[#16A34A]"
                />
                <StatCard
                  title="Total Transactions"
                  value={formatNumber(summary.totalTransactions)}
                  iconBg="bg-[#DBEAFE]"
                  iconColor="text-[#2563EB]"
                />
                <StatCard
                  title="Success Rate"
                  value={
                    summary.totalTransactions
                      ? `${((summary.successCount / summary.totalTransactions) * 100).toFixed(1)}%`
                      : '0%'
                  }
                  iconBg="bg-[#DCFCE7]"
                  iconColor="text-[#16A34A]"
                />
                <StatCard
                  title="Total Commission"
                  value={formatCurrency(summary.totalCommission)}
                  iconBg="bg-[#EDE9FE]"
                  iconColor="text-[#7C3AED]"
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {salesByDay?.length > 0 && (
                  <Card padding={false}>
                    <div className="p-5 border-b border-[#E2E8F0]">
                      <CardHeader title="Daily Sales" subtitle="Amount per day" />
                    </div>
                    <div className="p-4">
                      <ResponsiveContainer width="100%" height={220}>
                        <LineChart data={salesByDay}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis
                            dataKey="_id"
                            tick={{ fontSize: 11, fill: '#94A3B8' }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            tick={{ fontSize: 11, fill: '#94A3B8' }}
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={(v) => `₹${v / 1000}k`}
                          />
                          <Tooltip
                            formatter={(v) => [formatCurrency(v), 'Amount']}
                            contentStyle={{
                              fontSize: 12,
                              borderRadius: 8,
                              border: '1px solid #E2E8F0',
                            }}
                          />
                          <Line
                            type="monotone"
                            dataKey="totalAmount"
                            stroke="#2563EB"
                            strokeWidth={2}
                            dot={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                )}

                {salesByOperator?.length > 0 && (
                  <Card>
                    <CardHeader title="Sales by Operator" />
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={salesByOperator} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11, fill: '#94A3B8' }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => `₹${v / 1000}k`}
                        />
                        <YAxis
                          type="category"
                          dataKey="operatorName"
                          tick={{ fontSize: 11, fill: '#94A3B8' }}
                          tickLine={false}
                          axisLine={false}
                          width={70}
                        />
                        <Tooltip
                          formatter={(v) => [formatCurrency(v), 'Amount']}
                          contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #E2E8F0' }}
                        />
                        <Bar dataKey="amount" radius={[0, 3, 3, 0]}>
                          {salesByOperator.map((_, i) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </Card>
                )}
              </div>
            </>
          )}

          {tab === 'recharge' && (
            <Card padding={false}>
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
                <CardHeader title="Recharge Report" />
                <div className="flex items-center gap-2 flex-wrap">
                  <LimitSelector />
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value)
                      setRechargePage(1)
                    }}
                    className="text-sm border border-[#E2E8F0] rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value="">All Status</option>
                    {['SUCCESS', 'FAILED', 'PENDING', 'PROCESSING', 'REFUNDED', 'TIMEOUT'].map(
                      (s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      )
                    )}
                  </select>
                  <ExportButton type="recharge" />
                </div>
              </div>
              {rechargeLoading ? (
                <TableSkeleton rows={8} cols={6} />
              ) : !rechargeReport?.items?.length ? (
                <EmptyState title="No recharge data for this period" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {['Txn ID', 'Provider Rc ID', 'Provider', 'Retailer', 'Mobile', 'Operator', 'Amount', 'Status', 'Date'].map(
                            (h) => (
                              <th
                                key={h}
                                className="px-4 py-3 text-left text-xs font-medium text-[#94A3B8] uppercase tracking-wide whitespace-nowrap"
                              >
                                {h}
                              </th>
                            )
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {rechargeReport.items.map((txn) => (
                          <tr
                            key={txn._id}
                            className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]"
                          >
                            <td className="px-4 py-3 font-mono text-xs text-[#475569]">
                              {txn.txnId?.slice(-10)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#0891B2]">
                              {txn.providerTxnId || '—'}
                            </td>
                            <td className="px-4 py-3">
                              {txn.usedProvider === 'realrobo' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCFCE7] text-[#16A34A]">
                                  RealRobo
                                </span>
                              ) : txn.usedProvider === 'rkvrobo' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF3C7] text-[#B45309]">
                                  RkvRobo
                                </span>
                              ) : txn.usedProvider === 'mrobotics' ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DBEAFE] text-[#2563EB]">
                                  MRobotics
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F1F5F9] text-[#64748B]">
                                  —
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-[#0F172A]">{txn.user?.name || '—'}</td>
                            <td className="px-4 py-3">{txn.mobileNumber}</td>
                            <td className="px-4 py-3 text-[#475569]">
                              {txn.operator?.name || '—'}
                            </td>
                            <td className="px-4 py-3 font-mono font-medium">
                              {formatCurrency(txn.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge status={txn.status} />
                            </td>
                            <td className="px-4 py-3 text-xs text-[#94A3B8] whitespace-nowrap">
                              {formatDateTime(txn.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    pagination={rechargeReport.pagination}
                    onPageChange={setRechargePage}
                  />
                </>
              )}
            </Card>
          )}

          {tab === 'wallet' && (
            <Card padding={false}>
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
                <CardHeader title="Wallet Report" />
                <div className="flex items-center gap-2 flex-wrap">
                  <LimitSelector />
                  <ExportButton type="wallet" />
                </div>
              </div>
              {walletLoading ? (
                <TableSkeleton rows={8} cols={5} />
              ) : !walletReport?.items?.length ? (
                <EmptyState title="No wallet data for this period" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {['User', 'Type', 'Amount', 'Balance After', 'Description', 'Date'].map(
                            (h) => (
                              <th
                                key={h}
                                className="px-4 py-3 text-left text-xs font-medium text-[#94A3B8] uppercase tracking-wide whitespace-nowrap"
                              >
                                {h}
                              </th>
                            )
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {walletReport.items.map((txn) => (
                          <tr
                            key={txn._id}
                            className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]"
                          >
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#0F172A]">{txn.user?.name || '—'}</p>
                              <p className="text-xs text-[#94A3B8]">{txn.user?.phone}</p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`text-xs font-semibold ${
                                  txn.type === 'CREDIT' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                                }`}
                              >
                                {txn.type}
                              </span>
                            </td>
                            <td
                              className={`px-4 py-3 font-mono font-semibold ${
                                txn.type === 'CREDIT' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                              }`}
                            >
                              {txn.type === 'CREDIT' ? '+' : '-'}
                              {formatCurrency(txn.amount)}
                            </td>
                            <td className="px-4 py-3 font-mono">
                              {formatCurrency(txn.balanceAfter)}
                            </td>
                            <td className="px-4 py-3 text-[#475569] max-w-[180px] truncate">
                              {txn.description || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#94A3B8] whitespace-nowrap">
                              {formatDateTime(txn.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    pagination={walletReport.pagination}
                    onPageChange={setWalletPage}
                  />
                </>
              )}
            </Card>
          )}

          {tab === 'commission' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card>
                  <p className="text-xs text-[#94A3B8]">Total Retailers</p>
                  <p className="text-2xl font-bold font-mono text-[#0F172A] mt-1">
                    {commissionReport?.length || 0}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[#94A3B8]">Total Recharge Amount ({dateRange.startDate ? 'Selected Period' : 'All Time'})</p>
                  <p className="text-2xl font-bold font-mono text-[#0F172A] mt-1">
                    {formatCurrency(commissionReport?.reduce((sum, r) => sum + (r.totalAmount || 0), 0) || 0)}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-[#94A3B8]">Total Commission Paid ({dateRange.startDate ? 'Selected Period' : 'All Time'})</p>
                  <p className="text-2xl font-bold font-mono text-[#7C3AED] mt-1">
                    {formatCurrency(commissionReport?.reduce((sum, r) => sum + (r.totalCommission || 0), 0) || 0)}
                  </p>
                </Card>
              </div>

              <Card padding={false}>
                <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
                  <CardHeader
                    title="Commission Report"
                    subtitle={
                      dateRange.startDate && dateRange.endDate
                        ? `Per retailer commission earned (${dateRange.startDate} to ${dateRange.endDate})`
                        : 'Per retailer commission earned (All Time / Lifetime)'
                    }
                  />
                  <div className="flex items-center gap-2">
                    <ExportButton type="commission" />
                  </div>
                </div>
                {commissionLoading ? (
                  <TableSkeleton rows={8} cols={4} />
                ) : !commissionReport?.length ? (
                  <EmptyState title="No commission data for this period" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {['Retailer', 'Transactions', 'Total Amount', 'Commission'].map((h) => (
                            <th
                              key={h}
                              className="px-4 py-3 text-left text-xs font-medium text-[#94A3B8] uppercase tracking-wide whitespace-nowrap"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {commissionReport.map((row, i) => (
                          <tr key={row._id || i} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#0F172A]">
                                {row.retailer?.name || row.user?.name || row.name || '—'}
                              </p>
                              <p className="text-xs text-[#94A3B8]">
                                {row.retailer?.phone || row.user?.phone || row.phone}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-mono font-medium">
                              {formatNumber(row.totalTransactions ?? row.transactionCount ?? 0)}
                            </td>
                            <td className="px-4 py-3 font-mono font-medium text-[#0F172A]">
                              {formatCurrency(row.totalAmount)}
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-[#7C3AED]">
                              {formatCurrency(row.totalCommission)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex gap-1 bg-[#F1F5F9] p-1 rounded-lg w-fit">
            {RETAILER_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setRetailerTab(t.key)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  retailerTab === t.key
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#94A3B8] hover:text-[#475569]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {retailerTab === 'recharge' && (
            <Card padding={false}>
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
                <CardHeader title="My Recharge Report" />
                <div className="flex items-center gap-2 flex-wrap">
                  <LimitSelector />
                  <select
                    value={myRechargeStatus}
                    onChange={(e) => { setMyRechargeStatus(e.target.value); setMyRechargePage(1) }}
                    className="text-sm border border-[#E2E8F0] rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    <option value="">All Status</option>
                    {['SUCCESS', 'FAILED', 'PENDING', 'PROCESSING', 'REFUNDED', 'TIMEOUT'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <ExportButton type="my-recharge" />
                </div>
              </div>
              {myRechargeLoading ? (
                <TableSkeleton rows={8} cols={7} />
              ) : !myRechargeReport?.items?.length ? (
                <EmptyState title="No recharge data for this period" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {['Txn ID', 'Provider Rc ID', 'Mobile', 'Operator', 'Circle', 'Amount', 'Commission', 'Status', 'Date'].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-[#94A3B8] uppercase tracking-wide whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {myRechargeReport.items.map((txn) => (
                          <tr key={txn._id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors">
                            <td className="px-4 py-3 font-mono text-xs text-[#475569]">
                              {txn.txnId?.slice(-10)}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#0891B2]">
                              {txn.providerTxnId || '—'}
                            </td>
                            <td className="px-4 py-3 font-medium text-[#0F172A]">{txn.mobileNumber}</td>
                            <td className="px-4 py-3 text-[#475569]">{txn.operator?.name || '—'}</td>
                            <td className="px-4 py-3 text-[#475569]">{txn.circle?.name || '—'}</td>
                            <td className="px-4 py-3 font-mono font-medium text-[#0F172A]">{formatCurrency(txn.amount)}</td>
                            <td className="px-4 py-3 font-mono text-xs text-[#7C3AED]">
                              {txn.status === 'SUCCESS' && txn.commission ? formatCurrency(txn.commission) : '—'}
                            </td>
                            <td className="px-4 py-3"><StatusBadge status={txn.status} /></td>
                            <td className="px-4 py-3 text-xs text-[#94A3B8] whitespace-nowrap">{formatDateTime(txn.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination pagination={myRechargeReport.pagination} onPageChange={setMyRechargePage} />
                </>
              )}
            </Card>
          )}

          {retailerTab === 'wallet' && (
            <Card padding={false}>
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
                <CardHeader title="My Wallet Report" />
                <div className="flex items-center gap-2 flex-wrap">
                  <LimitSelector />
                  <ExportButton type="my-wallet" />
                </div>
              </div>
              {myWalletLoading ? (
                <TableSkeleton rows={8} cols={6} />
              ) : !myWalletReport?.items?.length ? (
                <EmptyState title="No wallet data for this period" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                          {['Txn ID', 'Type', 'Amount', 'Balance Before', 'Balance After', 'Description', 'Reference', 'Date'].map((h) => (
                            <th key={h} className="px-4 py-3 text-left text-xs font-medium text-[#94A3B8] uppercase tracking-wide whitespace-nowrap">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {myWalletReport.items.map((txn) => (
                          <tr key={txn._id} className="border-b border-[#E2E8F0] hover:bg-[#F8FAFC] transition-colors">
                            <td className="px-4 py-3 font-mono text-xs text-[#475569]">
                              {txn.txnId?.slice(-10)}
                            </td>
                            <td className="px-4 py-3">
                              <span className={`text-xs font-semibold ${WALLET_TYPE_COLOR[txn.type] || 'text-[#475569]'}`}>
                                {txn.type}
                              </span>
                            </td>
                            <td className={`px-4 py-3 font-mono font-semibold ${WALLET_TYPE_COLOR[txn.type] || 'text-[#475569]'}`}>
                              {['DEBIT', 'PENALTY'].includes(txn.type) ? '-' : '+'}{formatCurrency(txn.amount)}
                            </td>
                            <td className="px-4 py-3 font-mono text-[#475569]">{formatCurrency(txn.balanceBefore)}</td>
                            <td className="px-4 py-3 font-mono font-medium text-[#0F172A]">{formatCurrency(txn.balanceAfter)}</td>
                            <td className="px-4 py-3 text-[#475569] max-w-[140px] truncate">{txn.description || '—'}</td>
                            <td className="px-4 py-3 font-mono text-xs text-[#94A3B8]">
                              {txn.referenceId ? (
                                <span title={txn.referenceId}>{txn.referenceId.slice(-10)}</span>
                              ) : '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#94A3B8] whitespace-nowrap">{formatDateTime(txn.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination pagination={myWalletReport.pagination} onPageChange={setMyWalletPage} />
                </>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  )
}
