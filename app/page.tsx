'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { HiSearch, HiFilter, HiChevronDown, HiChevronUp } from 'react-icons/hi'
import { BsPin, BsPinFill, BsSend, BsBoxSeam, BsTruck, BsCheck2Circle, BsClockHistory } from 'react-icons/bs'
import { FiPackage, FiUser, FiCalendar, FiX, FiChevronRight, FiActivity, FiMessageSquare, FiTrash2 } from 'react-icons/fi'
import { IoClose } from 'react-icons/io5'

// ────────────────────────────────────────────────────
// Constants
// ────────────────────────────────────────────────────
const AGENT_ID = '699a71eff9f218c9deafb92b'

// ────────────────────────────────────────────────────
// TypeScript Interfaces
// ────────────────────────────────────────────────────
interface LineItem {
  line_number: number
  item_description: string
  sku: string
  quantity: number
  unit_price: string
  line_total: string
  expected_delivery: string
  status: string
}

interface StatusTimelineStep {
  stage: string
  date: string | null
  completed: boolean
}

interface PurchaseOrder {
  po_number: string
  customer_code: string
  customer_name: string
  order_date: string
  total_value: string
  currency: string
  overall_status: string
  line_items: LineItem[]
  status_timeline: StatusTimelineStep[]
}

interface AgentParsedResponse {
  query_interpreted?: string
  results_found?: boolean
  results_count?: number
  purchase_orders?: PurchaseOrder[]
  suggestions?: string[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string | AgentParsedResponse
  timestamp: string
  error?: boolean
}

interface FilterState {
  customerCode: string
  poNumber: string
  dateFrom: string
  dateTo: string
  status: string
}

// ────────────────────────────────────────────────────
// Sample Data
// ────────────────────────────────────────────────────
const SAMPLE_AGENT_RESPONSE: AgentParsedResponse = {
  query_interpreted: 'Showing all open purchase orders for customer C-4521',
  results_found: true,
  results_count: 2,
  purchase_orders: [
    {
      po_number: 'PO-2024-00847',
      customer_code: 'C-4521',
      customer_name: 'Apex Manufacturing Ltd.',
      order_date: '2024-11-15',
      total_value: '48,750.00',
      currency: 'USD',
      overall_status: 'Shipped',
      line_items: [
        {
          line_number: 1,
          item_description: 'Industrial Bearing Assembly - Grade A',
          sku: 'IBA-3021-A',
          quantity: 150,
          unit_price: '125.00',
          line_total: '18,750.00',
          expected_delivery: '2024-12-20',
          status: 'Shipped',
        },
        {
          line_number: 2,
          item_description: 'Hydraulic Cylinder Unit - 500mm',
          sku: 'HCU-500-M',
          quantity: 60,
          unit_price: '500.00',
          line_total: '30,000.00',
          expected_delivery: '2024-12-22',
          status: 'Processing',
        },
      ],
      status_timeline: [
        { stage: 'Ordered', date: '2024-11-15', completed: true },
        { stage: 'Confirmed', date: '2024-11-17', completed: true },
        { stage: 'Shipped', date: '2024-12-10', completed: true },
        { stage: 'Delivered', date: null, completed: false },
      ],
    },
    {
      po_number: 'PO-2024-00912',
      customer_code: 'C-4521',
      customer_name: 'Apex Manufacturing Ltd.',
      order_date: '2024-12-01',
      total_value: '12,400.00',
      currency: 'USD',
      overall_status: 'Confirmed',
      line_items: [
        {
          line_number: 1,
          item_description: 'Stainless Steel Fastener Kit - M12',
          sku: 'SSF-M12-KIT',
          quantity: 200,
          unit_price: '32.00',
          line_total: '6,400.00',
          expected_delivery: '2025-01-05',
          status: 'Pending',
        },
        {
          line_number: 2,
          item_description: 'Rubber Gasket Set - Heavy Duty',
          sku: 'RGS-HD-100',
          quantity: 300,
          unit_price: '20.00',
          line_total: '6,000.00',
          expected_delivery: '2025-01-08',
          status: 'Pending',
        },
      ],
      status_timeline: [
        { stage: 'Ordered', date: '2024-12-01', completed: true },
        { stage: 'Confirmed', date: '2024-12-03', completed: true },
        { stage: 'Shipped', date: null, completed: false },
        { stage: 'Delivered', date: null, completed: false },
      ],
    },
  ],
  suggestions: [
    'Show delivery dates for PO-2024-00847',
    'What is the status of all shipped orders?',
    'List cancelled POs in the last 30 days',
  ],
}

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'user',
    content: 'Show all open POs for customer C-4521',
    timestamp: new Date().toISOString(),
  },
  {
    id: 'sample-2',
    role: 'agent',
    content: SAMPLE_AGENT_RESPONSE,
    timestamp: new Date().toISOString(),
  },
]

// ────────────────────────────────────────────────────
// Helper: Status badge color
// ────────────────────────────────────────────────────
function getStatusClasses(status: string): string {
  const s = (status ?? '').toLowerCase()
  if (s === 'open') return 'bg-blue-100 text-blue-700 border-blue-200'
  if (s === 'confirmed') return 'bg-indigo-100 text-indigo-700 border-indigo-200'
  if (s === 'shipped') return 'bg-amber-100 text-amber-700 border-amber-200'
  if (s === 'delivered') return 'bg-green-100 text-green-700 border-green-200'
  if (s === 'cancelled') return 'bg-red-100 text-red-700 border-red-200'
  if (s === 'pending') return 'bg-slate-100 text-slate-600 border-slate-200'
  if (s === 'processing') return 'bg-purple-100 text-purple-700 border-purple-200'
  return 'bg-slate-100 text-slate-600 border-slate-200'
}

// ────────────────────────────────────────────────────
// Helper: Timeline icon
// ────────────────────────────────────────────────────
function getTimelineIcon(stage: string) {
  const s = (stage ?? '').toLowerCase()
  if (s === 'ordered') return <FiPackage className="w-4 h-4" />
  if (s === 'confirmed') return <BsCheck2Circle className="w-4 h-4" />
  if (s === 'shipped') return <BsTruck className="w-4 h-4" />
  if (s === 'delivered') return <BsBoxSeam className="w-4 h-4" />
  return <BsClockHistory className="w-4 h-4" />
}

// ────────────────────────────────────────────────────
// Helper: Markdown renderer
// ────────────────────────────────────────────────────
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

// ────────────────────────────────────────────────────
// Component: Status Timeline (horizontal stepper)
// ────────────────────────────────────────────────────
function StatusTimeline({ steps }: { steps: StatusTimelineStep[] }) {
  const safeSteps = Array.isArray(steps) ? steps : []
  if (safeSteps.length === 0) return null

  return (
    <div className="flex items-center w-full py-3 px-1 overflow-x-auto">
      {safeSteps.map((step, idx) => {
        const isLast = idx === safeSteps.length - 1
        const isActive = step?.completed && !safeSteps[idx + 1]?.completed
        return (
          <React.Fragment key={idx}>
            <div className="flex flex-col items-center min-w-[80px]">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all ${step?.completed ? (isActive ? 'bg-primary text-primary-foreground border-primary shadow-md' : 'bg-green-100 text-green-700 border-green-300') : 'bg-muted text-muted-foreground border-border'}`}>
                {getTimelineIcon(step?.stage ?? '')}
              </div>
              <span className={`text-xs mt-1.5 font-medium ${step?.completed ? 'text-foreground' : 'text-muted-foreground'}`}>
                {step?.stage ?? ''}
              </span>
              <span className="text-[10px] text-muted-foreground mt-0.5">
                {step?.date ?? '--'}
              </span>
            </div>
            {!isLast && (
              <div className={`flex-1 h-0.5 min-w-[24px] mx-1 rounded-full ${step?.completed ? 'bg-green-300' : 'bg-border'}`} />
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

// ────────────────────────────────────────────────────
// Component: Line Items Table (expandable)
// ────────────────────────────────────────────────────
function LineItemsTable({ items }: { items: LineItem[] }) {
  const [expanded, setExpanded] = useState(false)
  const safeItems = Array.isArray(items) ? items : []
  if (safeItems.length === 0) return null

  return (
    <div className="mt-2">
      <button onClick={() => setExpanded(!expanded)} className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors">
        {expanded ? <HiChevronUp className="w-3.5 h-3.5" /> : <HiChevronDown className="w-3.5 h-3.5" />}
        {safeItems.length} Line Item{safeItems.length !== 1 ? 's' : ''}
      </button>
      {expanded && (
        <div className="mt-2 rounded-lg border border-border overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="text-xs font-semibold py-2 px-3">#</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3">Item</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3">SKU</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3 text-right">Qty</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3 text-right">Unit Price</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3 text-right">Total</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3">Delivery</TableHead>
                <TableHead className="text-xs font-semibold py-2 px-3">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {safeItems.map((item, idx) => (
                <TableRow key={idx} className="hover:bg-muted/30 transition-colors">
                  <TableCell className="text-xs py-2 px-3 text-muted-foreground">{item?.line_number ?? idx + 1}</TableCell>
                  <TableCell className="text-xs py-2 px-3 font-medium max-w-[200px] truncate">{item?.item_description ?? ''}</TableCell>
                  <TableCell className="text-xs py-2 px-3 font-mono text-muted-foreground">{item?.sku ?? ''}</TableCell>
                  <TableCell className="text-xs py-2 px-3 text-right">{item?.quantity ?? 0}</TableCell>
                  <TableCell className="text-xs py-2 px-3 text-right">{item?.unit_price ?? ''}</TableCell>
                  <TableCell className="text-xs py-2 px-3 text-right font-medium">{item?.line_total ?? ''}</TableCell>
                  <TableCell className="text-xs py-2 px-3">{item?.expected_delivery ?? ''}</TableCell>
                  <TableCell className="text-xs py-2 px-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusClasses(item?.status ?? '')}`}>
                      {item?.status ?? ''}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────
// Component: PO Summary Card (used in chat + pinned)
// ────────────────────────────────────────────────────
function POCard({ po, pinned, onTogglePin, compact }: { po: PurchaseOrder; pinned: boolean; onTogglePin: () => void; compact?: boolean }) {
  return (
    <div className="rounded-xl border border-white/20 bg-white/60 backdrop-blur-md shadow-md p-4 mb-3 transition-all hover:shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-foreground">{po?.po_number ?? ''}</span>
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getStatusClasses(po?.overall_status ?? '')}`}>
              {po?.overall_status ?? ''}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><FiUser className="w-3 h-3" />{po?.customer_name ?? ''}</span>
            <span className="flex items-center gap-1"><FiCalendar className="w-3 h-3" />{po?.order_date ?? ''}</span>
          </div>
          <div className="mt-1.5 text-xs text-muted-foreground">
            Customer: <span className="font-mono font-medium text-foreground">{po?.customer_code ?? ''}</span>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={onTogglePin} className="p-1.5 rounded-md hover:bg-muted transition-colors">
                  {pinned ? <BsPinFill className="w-4 h-4 text-primary" /> : <BsPin className="w-4 h-4 text-muted-foreground" />}
                </button>
              </TooltipTrigger>
              <TooltipContent><p className="text-xs">{pinned ? 'Unpin' : 'Pin for reference'}</p></TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <span className="text-sm font-semibold text-foreground">{po?.currency ?? ''} {po?.total_value ?? ''}</span>
        </div>
      </div>
      {!compact && (
        <>
          <Separator className="my-3" />
          <StatusTimeline steps={Array.isArray(po?.status_timeline) ? po.status_timeline : []} />
          <LineItemsTable items={Array.isArray(po?.line_items) ? po.line_items : []} />
        </>
      )}
    </div>
  )
}

// ────────────────────────────────────────────────────
// Component: Loading skeleton for chat
// ────────────────────────────────────────────────────
function ChatLoadingSkeleton() {
  return (
    <div className="flex items-start gap-3 max-w-[85%]">
      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
        <BsBoxSeam className="w-4 h-4 text-primary" />
      </div>
      <div className="flex-1 space-y-3 rounded-xl bg-white/60 backdrop-blur-md border border-white/20 p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-primary animate-bounce" />
          <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.15s' }} />
          <div className="w-2 h-2 rounded-full bg-primary animate-bounce" style={{ animationDelay: '0.3s' }} />
          <span className="text-xs text-muted-foreground ml-2">Searching purchase orders...</span>
        </div>
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    </div>
  )
}

// ────────────────────────────────────────────────────
// ErrorBoundary (MANDATORY)
// ────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ────────────────────────────────────────────────────
// Main Page
// ────────────────────────────────────────────────────
export default function Page() {
  // Session
  const [sessionId] = useState(() => typeof window !== 'undefined' ? crypto.randomUUID() : '')

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Filter state
  const [filters, setFilters] = useState<FilterState>({
    customerCode: '',
    poNumber: '',
    dateFrom: '',
    dateTo: '',
    status: 'all',
  })
  const [recentSearches, setRecentSearches] = useState<string[]>([])

  // Pinned POs
  const [pinnedPOs, setPinnedPOs] = useState<PurchaseOrder[]>([])
  const [rightPanelOpen, setRightPanelOpen] = useState(false)

  // Sample data toggle
  const [showSampleData, setShowSampleData] = useState(false)

  // Computed: active messages
  const activeMessages = showSampleData && messages.length === 0 ? SAMPLE_MESSAGES : messages

  // Auto-scroll on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeMessages, loading])

  // ── Send message ──
  const sendMessage = useCallback(async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || loading) return

    setInputValue('')

    // Add user message
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, userMsg])

    // Track recent searches
    setRecentSearches(prev => {
      const updated = [trimmed, ...prev.filter(s => s !== trimmed)].slice(0, 5)
      return updated
    })

    // Call agent
    setLoading(true)
    setActiveAgentId(AGENT_ID)
    try {
      const result = await callAIAgent(trimmed, AGENT_ID, { session_id: sessionId })

      let parsedContent: AgentParsedResponse | string = ''
      let isError = false

      if (result?.success && result?.response) {
        let parsed = result.response.result
        if (typeof parsed === 'string') {
          try {
            parsed = parseLLMJson(parsed)
          } catch {
            // leave as string
          }
        }
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedContent = parsed as AgentParsedResponse
        } else if (typeof parsed === 'string') {
          parsedContent = parsed
        } else if (result.response?.message) {
          parsedContent = result.response.message
        } else {
          parsedContent = 'Received a response but could not parse it.'
        }
      } else {
        isError = true
        parsedContent = result?.error ?? result?.response?.message ?? 'An error occurred while contacting the agent.'
      }

      const agentMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'agent',
        content: parsedContent,
        timestamp: new Date().toISOString(),
        error: isError,
      }
      setMessages(prev => [...prev, agentMsg])
    } catch (err) {
      const agentMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'agent',
        content: 'Network error. Please try again.',
        timestamp: new Date().toISOString(),
        error: true,
      }
      setMessages(prev => [...prev, agentMsg])
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [loading, sessionId])

  // ── Apply filters ──
  const applyFilters = useCallback(() => {
    const parts: string[] = []
    if (filters.poNumber.trim()) parts.push(`PO number ${filters.poNumber.trim()}`)
    if (filters.customerCode.trim()) parts.push(`customer code ${filters.customerCode.trim()}`)
    if (filters.status && filters.status !== 'all') parts.push(`with status ${filters.status}`)
    if (filters.dateFrom) parts.push(`from ${filters.dateFrom}`)
    if (filters.dateTo) parts.push(`to ${filters.dateTo}`)
    if (parts.length === 0) {
      sendMessage('Show all recent purchase orders')
    } else {
      sendMessage(`Show purchase orders for ${parts.join(', ')}`)
    }
  }, [filters, sendMessage])

  // ── Pin toggle ──
  const togglePin = useCallback((po: PurchaseOrder) => {
    setPinnedPOs(prev => {
      const exists = prev.some(p => p.po_number === po.po_number)
      if (exists) return prev.filter(p => p.po_number !== po.po_number)
      return [...prev, po]
    })
    if (!rightPanelOpen) setRightPanelOpen(true)
  }, [rightPanelOpen])

  const isPinned = useCallback((poNumber: string) => {
    return pinnedPOs.some(p => p.po_number === poNumber)
  }, [pinnedPOs])

  // ── Render agent response content ──
  function renderAgentContent(content: string | AgentParsedResponse) {
    if (typeof content === 'string') {
      return renderMarkdown(content)
    }

    const data = content as AgentParsedResponse
    const purchaseOrders = Array.isArray(data?.purchase_orders) ? data.purchase_orders : []
    const suggestions = Array.isArray(data?.suggestions) ? data.suggestions : []

    return (
      <div className="space-y-3">
        {/* Query interpretation */}
        {data?.query_interpreted && (
          <p className="text-xs text-muted-foreground italic">{data.query_interpreted}</p>
        )}

        {/* Results count */}
        {data?.results_found !== undefined && (
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs font-medium">
              {data?.results_count ?? 0} result{(data?.results_count ?? 0) !== 1 ? 's' : ''} found
            </Badge>
          </div>
        )}

        {/* Purchase Orders */}
        {data?.results_found && purchaseOrders.length > 0 && (
          <div className="space-y-2 mt-2">
            {purchaseOrders.map((po, idx) => (
              <POCard
                key={po?.po_number ?? idx}
                po={po}
                pinned={isPinned(po?.po_number ?? '')}
                onTogglePin={() => togglePin(po)}
              />
            ))}
          </div>
        )}

        {/* No results */}
        {data?.results_found === false && (
          <div className="rounded-xl border border-border bg-white/40 backdrop-blur-sm p-4 text-center">
            <HiSearch className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
            <p className="text-sm font-medium text-foreground mb-1">No purchase orders found</p>
            <p className="text-xs text-muted-foreground">Try adjusting your search criteria</p>
          </div>
        )}

        {/* Suggestions */}
        {suggestions.length > 0 && (
          <div className="mt-3">
            <p className="text-xs text-muted-foreground mb-2">Suggested queries:</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((s, i) => (
                <button key={i} onClick={() => sendMessage(s)} className="text-xs px-3 py-1.5 rounded-full bg-primary/5 border border-primary/10 text-foreground hover:bg-primary/10 hover:border-primary/20 transition-all cursor-pointer">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Keyboard handler ──
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(inputValue)
    }
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gradient-to-br from-[hsl(210,20%,97%)] via-[hsl(220,25%,95%)] to-[hsl(230,15%,97%)] text-foreground font-sans" style={{ letterSpacing: '-0.01em', lineHeight: '1.55' }}>

        {/* ─── HEADER ─── */}
        <header className="h-14 border-b border-border/60 bg-white/70 backdrop-blur-xl sticky top-0 z-50 flex items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <FiPackage className="w-4 h-4 text-primary-foreground" />
            </div>
            <h1 className="text-base font-semibold text-foreground tracking-tight">PO Status Review</h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch id="sample-toggle" checked={showSampleData} onCheckedChange={setShowSampleData} />
            </div>
            <Separator orientation="vertical" className="h-6" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                <FiUser className="w-4 h-4 text-primary" />
              </div>
              <Badge variant="secondary" className="text-[10px] font-medium">KAM</Badge>
            </div>
          </div>
        </header>

        {/* ─── MAIN LAYOUT ─── */}
        <div className="flex h-[calc(100vh-56px)]">

          {/* ─── LEFT SIDEBAR: Quick Filters ─── */}
          <aside className="w-[280px] shrink-0 border-r border-border/60 bg-white/50 backdrop-blur-md flex flex-col">
            <div className="p-4 border-b border-border/40">
              <div className="flex items-center gap-2 mb-1">
                <HiFilter className="w-4 h-4 text-primary" />
                <h2 className="text-sm font-semibold text-foreground">Quick Filters</h2>
              </div>
              <p className="text-[11px] text-muted-foreground">Narrow down your PO search</p>
            </div>
            <ScrollArea className="flex-1">
              <div className="p-4 space-y-4">
                {/* Customer Code */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">Customer Code</Label>
                  <Input placeholder="e.g. C-4521" value={filters.customerCode} onChange={e => setFilters(prev => ({ ...prev, customerCode: e.target.value }))} className="h-9 text-sm bg-white/70" />
                </div>

                {/* PO Number */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">PO Number</Label>
                  <Input placeholder="e.g. PO-2024-00847" value={filters.poNumber} onChange={e => setFilters(prev => ({ ...prev, poNumber: e.target.value }))} className="h-9 text-sm bg-white/70" />
                </div>

                {/* Date Range */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">Date Range</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="date" value={filters.dateFrom} onChange={e => setFilters(prev => ({ ...prev, dateFrom: e.target.value }))} className="h-9 text-xs bg-white/70" />
                    <Input type="date" value={filters.dateTo} onChange={e => setFilters(prev => ({ ...prev, dateTo: e.target.value }))} className="h-9 text-xs bg-white/70" />
                  </div>
                </div>

                {/* Status */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">Status</Label>
                  <Select value={filters.status} onValueChange={v => setFilters(prev => ({ ...prev, status: v }))}>
                    <SelectTrigger className="h-9 text-sm bg-white/70">
                      <SelectValue placeholder="All Statuses" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Statuses</SelectItem>
                      <SelectItem value="Open">Open</SelectItem>
                      <SelectItem value="Confirmed">Confirmed</SelectItem>
                      <SelectItem value="Shipped">Shipped</SelectItem>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Apply Button */}
                <Button onClick={applyFilters} className="w-full h-9 text-sm font-medium">
                  <HiSearch className="w-4 h-4 mr-1.5" />
                  Apply Filters
                </Button>

                {/* Clear filters */}
                <button onClick={() => setFilters({ customerCode: '', poNumber: '', dateFrom: '', dateTo: '', status: 'all' })} className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors text-center py-1">
                  Clear all filters
                </button>
              </div>

              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <div className="p-4 border-t border-border/40">
                  <h3 className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                    <BsClockHistory className="w-3 h-3" />
                    Recent Searches
                  </h3>
                  <div className="space-y-1">
                    {recentSearches.map((search, idx) => (
                      <button key={idx} onClick={() => sendMessage(search)} className="w-full text-left text-xs px-2.5 py-1.5 rounded-lg hover:bg-muted/60 transition-colors text-muted-foreground hover:text-foreground truncate">
                        {search}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </ScrollArea>

            {/* Agent Status */}
            <div className="p-3 border-t border-border/40 bg-white/30">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${activeAgentId ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'}`} />
                <span className="text-[11px] text-muted-foreground">
                  PO Status Agent {activeAgentId ? '(Processing...)' : '(Ready)'}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                <FiActivity className="w-3 h-3" />
                Agent: {AGENT_ID.slice(0, 8)}...
              </p>
            </div>
          </aside>

          {/* ─── CENTER: Chat Interface ─── */}
          <main className="flex-1 flex flex-col min-w-0">
            {/* Chat Messages */}
            <ScrollArea className="flex-1">
              <div className="max-w-3xl mx-auto p-5 space-y-5">
                {/* Welcome message when empty */}
                {activeMessages.length === 0 && !loading && (
                  <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-5">
                      <FiMessageSquare className="w-8 h-8 text-primary" />
                    </div>
                    <h2 className="text-xl font-semibold text-foreground mb-2">Welcome to PO Status Review</h2>
                    <p className="text-sm text-muted-foreground mb-6 max-w-md">
                      Search and track purchase orders across your distribution network. Ask questions in natural language or use the filters on the left.
                    </p>
                    <div className="space-y-2 w-full max-w-sm">
                      <p className="text-xs font-medium text-muted-foreground">Try asking:</p>
                      {[
                        'Show all open POs for customer C-4521',
                        'What is the status of PO-2024-00847?',
                        'List all shipped orders this month',
                        'Show cancelled POs in the last 30 days',
                      ].map((q, i) => (
                        <button key={i} onClick={() => sendMessage(q)} className="w-full text-left text-sm px-4 py-2.5 rounded-xl bg-white/60 backdrop-blur-sm border border-white/30 hover:bg-white/80 hover:shadow-sm transition-all text-foreground">
                          <FiChevronRight className="w-3.5 h-3.5 inline mr-2 text-primary" />
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Messages */}
                {activeMessages.map(msg => (
                  <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'user' ? (
                      <div className="max-w-[75%] px-4 py-2.5 rounded-2xl rounded-br-md bg-primary text-primary-foreground text-sm shadow-sm">
                        {typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content)}
                      </div>
                    ) : (
                      <div className="flex items-start gap-3 max-w-[90%]">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                          <BsBoxSeam className="w-4 h-4 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          {msg.error ? (
                            <div className="rounded-xl border border-red-200 bg-red-50/80 backdrop-blur-sm p-4 shadow-sm">
                              <p className="text-sm text-red-700 font-medium mb-1">Error</p>
                              <p className="text-xs text-red-600">{typeof msg.content === 'string' ? msg.content : 'An unexpected error occurred.'}</p>
                              <Button variant="outline" size="sm" className="mt-2 text-xs h-7 border-red-200 text-red-600 hover:bg-red-50" onClick={() => {
                                const lastUserMsg = messages.filter(m => m.role === 'user').pop()
                                if (lastUserMsg && typeof lastUserMsg.content === 'string') {
                                  sendMessage(lastUserMsg.content)
                                }
                              }}>
                                Retry
                              </Button>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-white/60 backdrop-blur-md border border-white/20 p-4 shadow-sm">
                              {renderAgentContent(msg.content)}
                            </div>
                          )}
                          <span className="text-[10px] text-muted-foreground mt-1 block ml-1">
                            {msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Loading indicator */}
                {loading && <ChatLoadingSkeleton />}

                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Chat Input */}
            <div className="border-t border-border/60 bg-white/50 backdrop-blur-md p-4">
              <div className="max-w-3xl mx-auto flex gap-2">
                <Input
                  value={inputValue}
                  onChange={e => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about purchase orders..."
                  className="flex-1 h-11 text-sm bg-white/70 rounded-xl shadow-sm"
                  disabled={loading}
                />
                <Button onClick={() => sendMessage(inputValue)} disabled={loading || !inputValue.trim()} className="h-11 w-11 rounded-xl shrink-0" size="icon">
                  <BsSend className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </main>

          {/* ─── RIGHT PANEL: Pinned Results ─── */}
          {rightPanelOpen && (
            <aside className="w-[320px] shrink-0 border-l border-border/60 bg-white/50 backdrop-blur-md flex flex-col">
              <div className="p-4 border-b border-border/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BsPinFill className="w-4 h-4 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground">Pinned POs</h2>
                  <Badge variant="secondary" className="text-[10px]">{pinnedPOs.length}</Badge>
                </div>
                <div className="flex items-center gap-1">
                  {pinnedPOs.length > 0 && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button onClick={() => setPinnedPOs([])} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                            <FiTrash2 className="w-3.5 h-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent><p className="text-xs">Clear all pinned</p></TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                  <button onClick={() => setRightPanelOpen(false)} className="p-1.5 rounded-md hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                    <IoClose className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-3">
                  {pinnedPOs.length === 0 ? (
                    <div className="text-center py-12 px-4">
                      <BsPin className="w-8 h-8 mx-auto text-muted-foreground/40 mb-3" />
                      <p className="text-sm text-muted-foreground">No pinned POs yet</p>
                      <p className="text-xs text-muted-foreground mt-1">Pin purchase orders from the chat to compare them here</p>
                    </div>
                  ) : (
                    pinnedPOs.map(po => (
                      <POCard
                        key={po.po_number}
                        po={po}
                        pinned={true}
                        onTogglePin={() => togglePin(po)}
                        compact
                      />
                    ))
                  )}
                </div>
              </ScrollArea>
            </aside>
          )}

          {/* Toggle button for right panel when closed */}
          {!rightPanelOpen && (
            <button onClick={() => setRightPanelOpen(true)} className="fixed right-4 top-20 z-40 flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/70 backdrop-blur-md border border-border/60 shadow-md hover:shadow-lg transition-all text-xs font-medium text-foreground">
              <BsPin className="w-3.5 h-3.5" />
              Pinned
              {pinnedPOs.length > 0 && (
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center font-semibold">{pinnedPOs.length}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </ErrorBoundary>
  )
}
