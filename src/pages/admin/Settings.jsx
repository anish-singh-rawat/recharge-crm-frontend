import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Save, CheckCheck, ArrowUp, ArrowDown, Zap, Route, Plus, X, ShieldCheck, Smartphone } from 'lucide-react'
import toast from 'react-hot-toast'
import { settingsApi } from '@/api/settings'
import { operatorsApi } from '@/api/operators'
import { providerApi } from '@/api/provider'
import Card, { CardHeader } from '@/components/ui/Card'
import Input from '@/components/ui/Input'
import Button from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/LoadingSpinner'
import { extractError } from '@/utils/format'
import { useIsReady } from '@/hooks/useIsReady'
import useAuthStore from '@/store/authStore'

const PROVIDERS = [
  {
    id: 'mrobotics',
    label: 'MRobotics',
    description: 'Primary recharge API',
    color: 'bg-[#DBEAFE] text-[#2563EB]',
  },
  {
    id: 'realrobo',
    label: 'RealRobo',
    description: 'Secondary recharge API',
    color: 'bg-[#DCFCE7] text-[#16A34A]',
  },
  {
    id: 'rkvrobo',
    label: 'RkvRobo (MyJio)',
    description: 'RkvRobo MyJio Voucher / Recharge API',
    color: 'bg-[#FEF3C7] text-[#B45309]',
  },
]

function normalizeOrder(value) {
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    try { const p = JSON.parse(value); if (Array.isArray(p)) return p } catch {}
    return value ? [value] : ['mrobotics']
  }
  return ['mrobotics']
}

function ProviderPriorityCard({ priority, onSave, saving }) {
  const [order, setOrder] = useState(normalizeOrder(priority))

  useEffect(() => {
    setOrder(normalizeOrder(priority))
  }, [priority])

  const moveUp = (idx) => {
    if (idx === 0) return
    const next = [...order]
    ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
    setOrder(next)
  }

  const moveDown = (idx) => {
    if (idx === order.length - 1) return
    const next = [...order]
    ;[next[idx], next[idx + 1]] = [next[idx + 1], next[idx]]
    setOrder(next)
  }

  const toggleProvider = (id) => {
    if (order.includes(id)) {
      if (order.length === 1) {
        toast.error('At least one provider must be active')
        return
      }
      setOrder(order.filter((p) => p !== id))
    } else {
      setOrder([...order, id])
    }
  }

  return (
    <Card>
      <CardHeader
        title="Recharge Provider Priority"
        subtitle="First provider is tried first. On failure, next provider is attempted automatically."
        icon={<Zap size={16} className="text-[#2563EB]" />}
      />

      <div className="mt-4 space-y-2">
        {order.map((providerId, idx) => {
          const meta = PROVIDERS.find((p) => p.id === providerId)
          return (
            <div
              key={providerId}
              className="flex items-center gap-3 p-3 border border-[#E2E8F0] rounded-xl bg-[#F8FAFC]"
            >
              <div className="flex items-center justify-center w-7 h-7 rounded-full bg-[#E2E8F0] text-xs font-bold text-[#475569] shrink-0">
                {idx + 1}
              </div>
              <div className="flex-1 min-w-0">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${meta?.color || 'bg-[#F1F5F9] text-[#475569]'}`}>
                  {meta?.label || providerId}
                </span>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">{meta?.description}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => moveUp(idx)}
                  disabled={idx === 0}
                  className="p-1.5 rounded hover:bg-[#DBEAFE] disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-[#2563EB]"
                  title="Move up"
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => moveDown(idx)}
                  disabled={idx === order.length - 1}
                  className="p-1.5 rounded hover:bg-[#DBEAFE] disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-[#2563EB]"
                  title="Move down"
                >
                  <ArrowDown size={14} />
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-3">
        <p className="text-[11px] text-[#94A3B8] mb-2">Available providers:</p>
        <div className="flex gap-2 flex-wrap">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => toggleProvider(p.id)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                order.includes(p.id)
                  ? 'border-[#2563EB] bg-[#DBEAFE] text-[#2563EB]'
                  : 'border-[#E2E8F0] bg-white text-[#94A3B8] hover:border-[#CBD5E1]'
              }`}
            >
              {order.includes(p.id) ? '✓' : '+'} {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex justify-end">
        <Button
          size="sm"
          leftIcon={<Save size={14} />}
          loading={saving}
          onClick={() => onSave('recharge.provider.priority', order)}
        >
          Save Priority
        </Button>
      </div>
    </Card>
  )
}

const PROVIDER_OPTIONS = [
  { value: '', label: '— None (Global) —' },
  { value: 'mrobotics', label: 'MRobotics' },
  { value: 'realrobo', label: 'RealRobo' },
  { value: 'rkvrobo', label: 'RkvRobo (MyJio)' },
]

const RKVROBO_OPCODES = [
  { value: 'JIV', label: 'JIV — MyJio Voucher (robo.rkvrobo.in/myjio)' },
  { value: 'JIA', label: 'JIA — MyJio Amazon' },
  { value: 'JI', label: 'JI — Jio Regular' },
]

const PRESET_JIO_PLANS = [199, 239, 299, 349, 399, 719, 859]

function RkvRoboMyJioRoutingCard({ ready }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    enabled: false,
    baseUrl: 'https://robo.rkvrobo.in',
    opCode: 'JIV',
    jioAmounts: [349, 399],
    operatorCodes: ['JIO'],
    fallbackOnFail: true,
    apiToken: '',
  })
  const [amountInput, setAmountInput] = useState('')

  const { data: rkvConfig, isLoading } = useQuery({
    queryKey: ['provider', 'rkvrobo', 'config'],
    queryFn: () => providerApi.getRkvroboConfig(),
    select: (r) => r.data?.data?.config,
    enabled: ready,
  })

  useEffect(() => {
    if (rkvConfig) {
      setForm((prev) => ({
        ...prev,
        enabled: Boolean(rkvConfig.enabled),
        baseUrl: rkvConfig.baseUrl || 'https://robo.rkvrobo.in',
        opCode: rkvConfig.opCode || 'JIV',
        jioAmounts: Array.isArray(rkvConfig.jioAmounts) ? rkvConfig.jioAmounts : [349, 399],
        operatorCodes:
          Array.isArray(rkvConfig.operatorCodes) && rkvConfig.operatorCodes.length > 0
            ? rkvConfig.operatorCodes
            : ['JIO'],
        fallbackOnFail: rkvConfig.fallbackOnFail !== undefined ? Boolean(rkvConfig.fallbackOnFail) : true,
        apiToken: '',
      }))
    }
  }, [rkvConfig])

  const saveMutation = useMutation({
    mutationFn: (payload) => providerApi.updateRkvroboConfig(payload),
    onSuccess: (res) => {
      toast.success(res.data?.message || 'RkvRobo MyJio routing saved')
      queryClient.invalidateQueries({ queryKey: ['provider', 'rkvrobo', 'config'] })
      setForm((prev) => ({ ...prev, apiToken: '' }))
    },
    onError: (err) => toast.error(extractError(err)),
  })

  const addAmounts = (rawStr) => {
    const parts = String(rawStr || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!parts.length) return

    const nextSet = new Set(form.jioAmounts)
    for (const part of parts) {
      const num = Number(part)
      if (!Number.isFinite(num) || num < 0.01 || num > 10000) {
        toast.error(`Invalid plan amount "${part}" (₹0.01 – ₹10,000)`)
        return
      }
      nextSet.add(Number(num.toFixed(2)))
    }
    setForm((prev) => ({
      ...prev,
      jioAmounts: [...nextSet].sort((a, b) => a - b),
    }))
    setAmountInput('')
  }

  const removeAmount = (amt) => {
    setForm((prev) => ({
      ...prev,
      jioAmounts: prev.jioAmounts.filter((a) => a !== amt),
    }))
  }

  const toggleOperatorCode = (code) => {
    setForm((prev) => {
      const exists = prev.operatorCodes.includes(code)
      if (exists && prev.operatorCodes.length === 1) {
        toast.error('At least one Jio operator must be selected')
        return prev
      }
      return {
        ...prev,
        operatorCodes: exists
          ? prev.operatorCodes.filter((c) => c !== code)
          : [...prev.operatorCodes, code],
      }
    })
  }

  const handleSave = () => {
    const payload = {
      enabled: form.enabled,
      baseUrl: form.baseUrl.trim(),
      opCode: form.opCode.trim().toUpperCase(),
      jioAmounts: form.jioAmounts,
      operatorCodes: form.operatorCodes,
      fallbackOnFail: form.fallbackOnFail,
      ...(form.apiToken.trim() ? { apiToken: form.apiToken.trim() } : {}),
    }
    saveMutation.mutate(payload)
  }

  return (
    <Card>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <CardHeader
          title="RkvRobo / MyJio Dynamic Plan Routing"
          subtitle="SuperAdmin rule: route specific Jio plan amounts (e.g. ₹349, ₹399) directly to robo.rkvrobo.in"
          icon={<Smartphone size={16} className="text-[#D97706]" />}
        />
        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <p className={`text-xs font-bold ${form.enabled ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
              {form.enabled ? 'RkvRobo Routing ON' : 'RkvRobo Routing OFF'}
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              {form.enabled
                ? 'Matching Jio plans route to RkvRobo'
                : 'Using default provider (MRobotics / RealRobo)'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.enabled}
            onClick={() => setForm((p) => ({ ...p, enabled: !p.enabled }))}
            className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              form.enabled
                ? 'bg-[#16A34A] border-[#15803D]'
                : 'bg-[#E2E8F0] border-[#CBD5E1]'
            }`}
            title={form.enabled ? 'Click to turn OFF RkvRobo routing' : 'Click to turn ON RkvRobo routing'}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                form.enabled ? 'translate-x-8' : 'translate-x-1'
              }`}
            />
            <span
              className={`absolute text-[9px] font-bold uppercase ${
                form.enabled ? 'left-1.5 text-white' : 'right-1.5 text-[#475569]'
              }`}
            >
              {form.enabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {!isLoading && !form.enabled && (
        <div className="mt-3 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
          RkvRobo routing is currently <strong>OFF</strong>. All Jio recharges will go to your regular provider (MRobotics / RealRobo). Turn the switch <strong>ON</strong> above and click <strong>Save RkvRobo Routing</strong> to activate it.
        </div>
      )}

      {isLoading ? (
        <div className="mt-4 space-y-2">
          <div className="h-10 bg-[#F1F5F9] rounded-lg animate-pulse" />
          <div className="h-20 bg-[#F1F5F9] rounded-lg animate-pulse" />
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* Dynamic Jio Plan Amounts */}
          <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/60 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <p className="text-xs font-bold text-[#92400E] uppercase tracking-wide">
                  Dynamic Jio Plan Amounts (₹)
                </p>
                <p className="text-[11px] text-[#B45309]">
                  Any Jio recharge matching these amounts will automatically route to RkvRobo ({form.opCode}) first.
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                {form.jioAmounts.length} plan(s) configured
              </span>
            </div>

            {/* Active plan chips */}
            <div className="flex flex-wrap gap-2">
              {form.jioAmounts.length === 0 ? (
                <span className="text-xs text-[#94A3B8] italic">
                  No plan amounts added yet. Add amounts below.
                </span>
              ) : (
                form.jioAmounts.map((amt) => (
                  <span
                    key={amt}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#F59E0B]/40 text-xs font-bold font-mono text-[#92400E] shadow-xs"
                  >
                    ₹{amt}
                    <button
                      type="button"
                      onClick={() => removeAmount(amt)}
                      className="text-[#B45309] hover:text-[#DC2626] transition-colors cursor-pointer"
                      title={`Remove ₹${amt}`}
                    >
                      <X size={13} />
                    </button>
                  </span>
                ))
              )}
            </div>

            {/* Add amount input */}
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="text"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addAmounts(amountInput)
                  }
                }}
                placeholder="Enter amount (e.g. 349 or 299, 349, 399)"
                className="flex-1 min-w-[200px] px-3 py-1.5 text-sm border border-[#FCD34D] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#D97706] font-mono"
              />
              <Button
                type="button"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={() => addAmounts(amountInput)}
              >
                Add Plan
              </Button>
            </div>

            {/* Quick presets */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1">
              <span className="text-[11px] text-[#92400E] font-medium">Quick add:</span>
              {PRESET_JIO_PLANS.map((preset) => {
                const added = form.jioAmounts.includes(preset)
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={added}
                    onClick={() => addAmounts(String(preset))}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border transition-colors ${
                      added
                        ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#B45309] opacity-60 cursor-default'
                        : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#D97706] hover:text-[#92400E] cursor-pointer'
                    }`}
                  >
                    + ₹{preset}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Service OpCode & Operator Matching */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                RkvRobo Service OpCode
              </label>
              <select
                value={RKVROBO_OPCODES.some((o) => o.value === form.opCode) ? form.opCode : 'CUSTOM'}
                onChange={(e) => {
                  if (e.target.value !== 'CUSTOM') {
                    setForm((p) => ({ ...p, opCode: e.target.value }))
                  }
                }}
                className="w-full text-sm border border-[#E2E8F0] rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {RKVROBO_OPCODES.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
                <option value="CUSTOM">Custom OpCode</option>
              </select>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[11px] text-[#64748B]">Active OpCode:</span>
                <input
                  type="text"
                  value={form.opCode}
                  onChange={(e) => setForm((p) => ({ ...p, opCode: e.target.value.toUpperCase() }))}
                  className="w-24 px-2 py-1 text-xs font-mono font-bold border border-[#E2E8F0] rounded bg-[#F8FAFC] uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1.5">
                Match CRM Jio Operators
              </label>
              <div className="flex flex-wrap gap-2">
                {[
                  { code: 'JIO', label: 'JIO (Prepaid)' },
                  { code: 'JIO_POST', label: 'JIO_POST (Postpaid)' },
                ].map((op) => {
                  const active = form.operatorCodes.includes(op.code)
                  return (
                    <button
                      key={op.code}
                      type="button"
                      onClick={() => toggleOperatorCode(op.code)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#DBEAFE] border-[#93C5FD] text-[#1D4ED8]'
                          : 'bg-white border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {op.label}
                    </button>
                  )
                })}
              </div>
              <div className="mt-3">
                <label className="flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.fallbackOnFail}
                    onChange={(e) => setForm((p) => ({ ...p, fallbackOnFail: e.target.checked }))}
                    className="rounded border-[#CBD5E1] text-[#2563EB]"
                  />
                  Fallback to MRobotics / RealRobo if RkvRobo fails
                </label>
                <p className="text-[11px] text-[#94A3B8] ml-5 mt-0.5">
                  If checked, failed RkvRobo recharges will automatically try the next provider. If unchecked, failed orders refund to the wallet immediately.
                </p>
              </div>
            </div>
          </div>

          {/* Credentials */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0]">
            <Input
              label="RkvRobo Base URL"
              value={form.baseUrl}
              onChange={(e) => setForm((p) => ({ ...p, baseUrl: e.target.value }))}
              placeholder="https://robo.rkvrobo.in"
            />
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#475569]">API Token (Bearer)</label>
                {rkvConfig?.hasApiToken ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#16A34A]">
                    <ShieldCheck size={11} />
                    {rkvConfig.maskedToken}
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-[#DC2626]">Not configured</span>
                )}
              </div>
              <input
                type="password"
                value={form.apiToken}
                onChange={(e) => setForm((p) => ({ ...p, apiToken: e.target.value }))}
                placeholder={rkvConfig?.hasApiToken ? 'Leave blank to keep saved token' : 'Paste RkvRobo Bearer token'}
                autoComplete="new-password"
                className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB] font-mono"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[11px] text-[#64748B]">
              Your API token is stored with AES encryption and sent securely via the <code>Authorization: Bearer</code> header.
            </p>
            <Button
              size="sm"
              leftIcon={<Save size={14} />}
              loading={saveMutation.isPending}
              onClick={handleSave}
            >
              Save RkvRobo Routing
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function PerOperatorRoutingCard({ ready }) {
  const queryClient = useQueryClient()

  const { data: operators = [], isLoading } = useQuery({
    queryKey: ['operators-active-all'],
    queryFn: () => operatorsApi.getOperators({ limit: 100 }),
    select: (r) => r.data?.data?.items || [],
    enabled: ready,
  })

  // local draft state: { [operatorId]: { primary, secondary } }
  const [draft, setDraft] = useState({})

  useEffect(() => {
    if (operators.length > 0) {
      const initial = {}
      operators.forEach((op) => {
        initial[op._id] = {
          primary: op.primaryProvider || '',
          secondary: op.secondaryProvider || '',
        }
      })
      setDraft(initial)
    }
  }, [operators])

  const saveMutation = useMutation({
    mutationFn: async () => {
      const updates = operators.map((op) => {
        const d = draft[op._id] || {}
        return operatorsApi.updateOperator(op._id, {
          primaryProvider: d.primary || null,
          secondaryProvider: d.secondary || null,
        })
      })
      return Promise.all(updates)
    },
    onSuccess: () => {
      toast.success('Provider routing saved for all operators')
      queryClient.invalidateQueries({ queryKey: ['operators'] })
      queryClient.invalidateQueries({ queryKey: ['operators-active-all'] })
    },
    onError: (err) => toast.error(extractError(err)),
  })

  const setField = (opId, field, value) => {
    setDraft((prev) => ({ ...prev, [opId]: { ...prev[opId], [field]: value } }))
  }

  return (
    <Card>
      <CardHeader
        title="Per-Operator Provider Routing"
        subtitle="Set primary & secondary recharge provider for each operator. Overrides global priority."
        icon={<Route size={16} className="text-[#7C3AED]" />}
      />

      {isLoading ? (
        <div className="mt-4 space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 bg-[#F1F5F9] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : operators.length === 0 ? (
        <p className="text-sm text-[#94A3B8] mt-4">No operators found. Add operators first.</p>
      ) : (
        <div className="mt-4 space-y-0 rounded-xl border border-[#E2E8F0] overflow-hidden">
          {/* Table header */}
          <div className="grid grid-cols-[1fr_160px_160px] gap-3 px-4 py-2 bg-[#F8FAFC] border-b border-[#E2E8F0]">
            <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wide">Operator</span>
            <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wide">Primary</span>
            <span className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wide">Secondary</span>
          </div>

          {operators.map((op, idx) => (
            <div
              key={op._id}
              className={`grid grid-cols-[1fr_160px_160px] gap-3 items-center px-4 py-2.5 ${
                idx % 2 === 0 ? 'bg-white' : 'bg-[#FAFAFA]'
              } border-b border-[#E2E8F0] last:border-b-0`}
            >
              <div>
                <p className="text-sm font-medium text-[#0F172A]">{op.name}</p>
                <p className="text-[11px] text-[#94A3B8] font-mono">{op.code}</p>
              </div>
              <select
                value={draft[op._id]?.primary || ''}
                onChange={(e) => setField(op._id, 'primary', e.target.value)}
                className="text-sm border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 w-full focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-[#7C3AED] bg-white text-[#0F172A]"
              >
                {PROVIDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
              <select
                value={draft[op._id]?.secondary || ''}
                onChange={(e) => setField(op._id, 'secondary', e.target.value)}
                className="text-sm border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 w-full focus:outline-none focus:ring-2 focus:ring-[#7C3AED] focus:border-[#7C3AED] bg-white text-[#0F172A]"
              >
                {PROVIDER_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex items-center justify-between">
        <p className="text-[11px] text-[#94A3B8]">
          💡 "None" means the operator will use the global provider priority above.
        </p>
        <Button
          size="sm"
          leftIcon={<Save size={14} />}
          loading={saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
          className="bg-[#7C3AED] hover:bg-[#6D28D9]"
        >
          Save Routing
        </Button>
      </div>
    </Card>
  )
}


const SETTING_GROUPS = [
  {
    label: 'Application',
    keys: ['app.maintenanceMode', 'app.supportEmail', 'app.appName'],
  },
  {
    label: 'Wallet',
    keys: [
      'wallet.commissionRate',
      'wallet.minRechargeAmount',
      'wallet.maxRechargeAmount',
    ],
  },
]


export default function Settings() {
  const queryClient = useQueryClient()
  const { isSuperAdmin } = useAuthStore()
  const [values, setValues] = useState({})
  const [saving, setSaving] = useState({})
  const ready = useIsReady()

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', 'all'],
    queryFn: () => settingsApi.getAllSettings({ limit: 50 }),
    select: (r) => {
      const d = r.data.data
      const items = d?.items || (Array.isArray(d) ? d : [])
      const map = {}
      items.forEach((s) => { map[s.key] = s.value })
      return map
    },
    enabled: ready,
  })

  useEffect(() => {
    if (settings) setValues(settings)
  }, [settings])

  const updateMutation = useMutation({
    mutationFn: ({ key, value }) => settingsApi.updateSetting(key, value),
    onSuccess: (_, vars) => {
      toast.success(`Setting "${vars.key}" updated`)
      queryClient.invalidateQueries({ queryKey: ['settings'] })
      setSaving((s) => ({ ...s, [vars.key]: false }))
    },
    onError: (err, vars) => {
      toast.error(extractError(err))
      setSaving((s) => ({ ...s, [vars.key]: false }))
    },
  })

  const bulkUpdateMutation = useMutation({
    mutationFn: () =>
      settingsApi.bulkUpdateSettings(
        Object.entries(values).map(([key, value]) => ({ key, value }))
      ),
    onSuccess: () => {
      toast.success('All settings saved')
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (err) => toast.error(extractError(err)),
  })

  const handleSave = (key, overrideValue) => {
    const value = overrideValue !== undefined ? overrideValue : (values[key] ?? settings?.[key])
    setSaving((s) => ({ ...s, [key]: true }))
    updateMutation.mutate({ key, value })
  }

  if (isLoading) return <PageLoader />

  const currentValues = { ...settings, ...values }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F172A]">Settings</h1>
        <p className="text-sm text-[#94A3B8] mt-0.5">Configure application settings</p>
      </div>

      {isSuperAdmin() && Object.keys(values).length > 0 && (
        <div className="flex justify-end">
          <Button
            leftIcon={<CheckCheck size={15} />}
            onClick={() => bulkUpdateMutation.mutate()}
            loading={bulkUpdateMutation.isPending}
          >
            Save All
          </Button>
        </div>
      )}

      {SETTING_GROUPS.map((group) => (
        <Card key={group.label}>
          <CardHeader title={group.label} />
          <div className="space-y-4">
            {group.keys.map((key) => (
              <div key={key} className="flex items-end gap-3">
                <div className="flex-1">
                  <Input
                    label={key}
                    value={currentValues[key] ?? ''}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, [key]: e.target.value }))
                    }
                    placeholder="Value"
                  />
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={saving[key]}
                  leftIcon={<Save size={14} />}
                  onClick={() => handleSave(key)}
                >
                  Save
                </Button>
              </div>
            ))}
          </div>
        </Card>
      ))}

     {/* additional implementation */}
      {isSuperAdmin() && <RkvRoboMyJioRoutingCard ready={ready} />}

      <ProviderPriorityCard
        priority={currentValues['recharge.provider.priority']}
        saving={saving['recharge.provider.priority']}
        onSave={handleSave}
      />

      <PerOperatorRoutingCard ready={ready} />

      <Card>
        <CardHeader title="All Settings" subtitle="Raw settings view" />
        <div className="divide-y divide-[#E2E8F0]">
          {Object.entries(currentValues).map(([key, val]) => (
            <div
              key={key}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <span className="font-mono text-xs text-[#475569]">{key}</span>
              <div className="flex items-center gap-2">
                <input
                  disabled={true} // additional implementation
                  value={currentValues[key] ?? ''}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, [key]: e.target.value }))
                  }
                  className="text-sm border border-[#E2E8F0] rounded px-2 py-1 w-40 focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                />
                <button
                  onClick={() => handleSave(key)} // additional implementation
                  className="p-1.5 rounded hover:bg-[#DBEAFE] text-[#2563EB] transition-colors"
                  title="Save"
                >
                  <Save size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
