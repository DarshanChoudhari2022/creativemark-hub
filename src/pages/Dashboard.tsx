import { useState, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Users, Target, Wallet, UserCog, Handshake, TrendingUp, Calendar, AlertTriangle, Clock, ArrowUpRight, MessageSquare, Zap, Bell, PiggyBank, Package, ShoppingCart, Search, CheckCircle2, Trash2, Receipt, Plus, Send } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, CartesianGrid, AreaChart, Area } from "recharts";
import { WA_TEMPLATES } from "@/data/recoveries";
import { formatINR, formatINRCompact, formatDateDDMMYYYY, waLink } from "@/lib/format";
import { PageHeader } from "@/components/shared";
import { Masked, useMask } from "@/components/Masked";
import { FieldTeamWidget } from "@/components/FieldTeamWidget";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { calculateUnifiedRevenue, syncClientAndBillPayments } from "@/lib/payments";

/* KPI card with accent strip */
const KPI = ({ icon: Icon, label, value, hint, hintColor, accent, onClick }: {
  icon: React.ElementType; label: string; value: string; hint?: string; hintColor?: string; accent?: boolean; onClick?: () => void;
}) => (
  <div className={`kpi-card relative overflow-hidden ${onClick ? "cursor-pointer hover:shadow-md transition-shadow" : ""}`} onClick={onClick}>
    <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />
    <div className="flex items-start justify-between pt-1">
      <div>
        <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">{label}</div>
        <div className={`mt-2 text-3xl font-extrabold ${accent ? "text-primary" : "text-foreground"}`}>{value}</div>
        {hint && <div className={`text-xs mt-1 font-medium ${hintColor || "text-muted-foreground"}`}>{hint}</div>}
      </div>
      <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${accent ? "bg-primary/10 text-primary" : "bg-muted text-foreground"}`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
  </div>
);

const STAGE_COLORS: Record<string, string> = {
  New: "#3B82F6", Contacted: "#8B5CF6", "Quotation Sent": "#F59E0B",
  Negotiation: "#F97316", Converted: "#10B981", Lost: "#6B7280",
};

const Dashboard = () => {
  const navigate = useNavigate();

  // Live data state
  const [clients, setClients] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [partners, setPartners] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [productSales, setProductSales] = useState<any[]>([]);
  const [salaryPayments, setSalaryPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Breakdown modal for Amount Received
  const [receivedModalOpen, setReceivedModalOpen] = useState(false);

  // Breakdown modal for Amount Pending
  const [pendingModalOpen, setPendingModalOpen] = useState(false);
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingFilter, setPendingFilter] = useState("all");

  // Distributed (salary) modal
  const [distributedModalOpen, setDistributedModalOpen] = useState(false);
  const [distTab, setDistTab] = useState<"earnings" | "disbursements">("earnings");
  const [distSearch, setDistSearch] = useState("");
  const [distEmpFilter, setDistEmpFilter] = useState("all");
  const [receivedSearch, setReceivedSearch] = useState("");
  const [receivedModeFilter, setReceivedModeFilter] = useState("all");

  // Expenses management & entry modal
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState("");
  const [expenseCatFilter, setExpenseCatFilter] = useState("all");
  const [newExpenseForm, setNewExpenseForm] = useState({
    title: "",
    amount: "",
    category: "Other",
    date: new Date().toISOString().slice(0, 10),
    description: "",
  });
  const [expenseSaving, setExpenseSaving] = useState(false);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      const [cRes, lRes, eRes, qRes, pRes, evRes, tRes, payRes, expRes, projRes, salesRes, salRes] = await Promise.all([
        supabase.from("clients").select("*"),
        supabase.from("leads").select("*, employees!leads_assigned_to_fkey(name)"),
        supabase.from("employees").select("*, work_logs(amount)"),
        supabase.from("quotations").select("*"),
        supabase.from("partners").select("*, partner_leads(*), partner_ledger(*)"),
        supabase.from("calendar_events").select("*, calendar_event_assignments(employee_id, employees(name))"),
        supabase.from("lead_tasks").select("*, leads(name, organization)"),
        supabase.from("payment_history").select("*"),
        supabase.from("expenses").select("*"),
        supabase.from("projects").select("id, title, project_type, status").then(r => r, () => ({ data: [] as any[], error: null as any })),
        supabase.from("project_sales").select("project_id, amount, extra_charges, sale_expenses, commission_amount, sale_date").then(r => r, () => ({ data: [] as any[], error: null as any })),
        supabase.from("salary_payments").select("*, employees(name, role)").then(r => r, () => ({ data: [] as any[], error: null as any })),
      ]);
      setClients(cRes.data || []);
      setLeads(lRes.data || []);
      setEmployees(eRes.data || []);
      setQuotations(qRes.data || []);
      setPartners(pRes.data || []);
      setEvents(evRes.data || []);
      setTasks(tRes.data || []);
      setPayments(payRes.data || []);
      setExpenses(expRes.data || []);
      setProjects(projRes.data || []);
      setProductSales(salesRes.data || []);
      setSalaryPayments(salRes.data || []);
      setLoading(false);
    };
    fetchAll();
  }, []);

  // Single source of truth: unified revenue calculation matching Financials & Clients
  const {
    allBills,
    totalBilled,
    totalReceived,
    totalOutstanding,
    paymentTransactions,
    pendingItems,
  } = useMemo(() => 
    calculateUnifiedRevenue(quotations, payments, clients),
  [quotations, payments, clients]);

  const totalExpenses = useMemo(() => 
    expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0), 
  [expenses]);

  // Per-employee Total Earned map (from work_logs)
  const totalEarnedByEmployee = useMemo(() => {
    const map: Record<string, number> = {};
    employees.forEach((e: any) => {
      const earned = (e.work_logs || []).reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0);
      map[e.id] = earned;
    });
    return map;
  }, [employees]);

  // Total calculated money earned by all employees
  const totalEarnedAll = useMemo(() =>
    Object.values(totalEarnedByEmployee).reduce((s, v) => s + v, 0),
  [totalEarnedByEmployee]);

  // Distributed = Total money earned / distributed to employees (or salary disbursements if recorded)
  const totalDistributed = useMemo(() => {
    const salaryPaid = salaryPayments.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0);
    return totalEarnedAll > 0 ? totalEarnedAll : salaryPaid;
  }, [totalEarnedAll, salaryPayments]);

  const totalSalaryPaid = useMemo(() =>
    salaryPayments.reduce((s, p) => s + (Number(p.amount_paid) || 0), 0),
  [salaryPayments]);

  // Per-employee disbursement and earnings breakdown for modal
  const distByEmployee = useMemo(() => {
    const map: Record<string, { id: string; name: string; role: string; total: number; totalPaid: number; totalEarned: number; workLogsCount: number; status: string; payments: any[] }> = {};
    
    // 1. Initialize with ALL employees from the system
    employees.forEach((e: any) => {
      const earned = (e.work_logs || []).reduce((s: number, l: any) => s + (Number(l.amount) || 0), 0);
      map[e.id] = {
        id: e.id,
        name: e.name || "Unknown",
        role: e.role || "Team Member",
        total: 0,
        totalPaid: 0,
        totalEarned: earned,
        workLogsCount: (e.work_logs || []).length,
        status: e.status || "Active",
        payments: []
      };
    });

    // 2. Add recorded salary payments
    salaryPayments.forEach((p: any) => {
      const empId = p.employee_id || "unknown";
      const empName = p.employees?.name || "Unknown";
      const empRole = p.employees?.role || "";
      if (!map[empId]) {
        map[empId] = {
          id: empId,
          name: empName,
          role: empRole,
          total: 0,
          totalPaid: 0,
          totalEarned: totalEarnedByEmployee[empId] || 0,
          workLogsCount: 0,
          status: "Active",
          payments: []
        };
      }
      const paid = Number(p.amount_paid) || 0;
      map[empId].total += paid;
      map[empId].totalPaid += paid;
      map[empId].payments.push(p);
    });

    // Sort by highest earners first so employees with money earned appear right at the top
    return Object.values(map).sort((a, b) => b.totalEarned - a.totalEarned || b.total - a.total || a.name.localeCompare(b.name));
  }, [employees, salaryPayments, totalEarnedByEmployee]);

  // Filtered employees for the Employee Earnings tab
  const filteredDistEmployees = useMemo(() => {
    const q = distSearch.toLowerCase().trim();
    return distByEmployee.filter(emp => {
      const matchesSearch = !q || emp.name.toLowerCase().includes(q) || emp.role.toLowerCase().includes(q);
      const matchesEmp = distEmpFilter === "all" || emp.id === distEmpFilter;
      return matchesSearch && matchesEmp;
    });
  }, [distByEmployee, distSearch, distEmpFilter]);

  const filteredDistPayments = useMemo(() => {
    const q = distSearch.toLowerCase().trim();
    return salaryPayments
      .filter((p: any) => {
        const name = (p.employees?.name || "").toLowerCase();
        const label = (p.month_label || "").toLowerCase();
        const ref = (p.reference || "").toLowerCase();
        const matchesSearch = !q || name.includes(q) || label.includes(q) || ref.includes(q);
        const matchesEmp = distEmpFilter === "all" || (p.employee_id === distEmpFilter);
        return matchesSearch && matchesEmp;
      })
      .sort((a: any, b: any) => new Date(b.payment_date || b.created_at || 0).getTime() - new Date(a.payment_date || a.created_at || 0).getTime());
  }, [salaryPayments, distSearch, distEmpFilter]);

  const filteredDistTotal = useMemo(() =>
    filteredDistPayments.reduce((s: number, p: any) => s + (Number(p.amount_paid) || 0), 0),
  [filteredDistPayments]);

  const activeClients = useMemo(() => clients.filter(c => c.status === "Active").length, [clients]);
  const activeLeads = useMemo(() => leads.filter(l => l.stage !== "Converted" && l.stage !== "Lost").length, [leads]);
  const overdueQuotations = useMemo(() =>
    (pendingItems || []).filter(item => item.daysOverdue > 0).length,
  [pendingItems]);
  const partnerLeads = useMemo(() =>
    partners.reduce((s, p) => s + (p.partner_leads?.length || 0), 0), [partners]);

  // Filtered pending items for Amount Pending breakdown modal
  const filteredPendingItems = useMemo(() => {
    return (pendingItems || []).filter((item) => {
      const q = pendingSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.clientName.toLowerCase().includes(q) ||
        item.invoiceNo.toLowerCase().includes(q);

      const matchFilter =
        pendingFilter === "all" ||
        (pendingFilter === "overdue" && item.daysOverdue > 0) ||
        (pendingFilter === "partial" && item.amountPaid > 0) ||
        (pendingFilter === "bill" && item.type === "Bill") ||
        (pendingFilter === "quotation" && item.type === "Quotation") ||
        (pendingFilter === "dues" && item.type === "Client Dues");

      return matchSearch && matchFilter;
    });
  }, [pendingItems, pendingSearch, pendingFilter]);

  const totalPendingFiltered = useMemo(() =>
    filteredPendingItems.reduce((s, it) => s + it.pendingAmount, 0),
  [filteredPendingItems]);

  // ── Revenue chart (monthly from unified bills & payment transactions) ──
  const revenueData = useMemo(() => {
    const months: Record<string, { received: number; billed: number }> = {};
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = d.toLocaleString("default", { month: "short" });
      months[key] = { received: 0, billed: 0 };
    }
    allBills.forEach(q => {
      if (!q.date && !q.created_at) return;
      const d = new Date(q.date || q.created_at);
      const key = d.toLocaleString("default", { month: "short" });
      if (months[key]) {
        months[key].billed += Number(q.grand_total || q.total_amount || 0);
      }
    });

    paymentTransactions.forEach(p => {
      if (!p.date) return;
      const d = new Date(p.date);
      const key = d.toLocaleString("default", { month: "short" });
      if (months[key]) {
        months[key].received += Number(p.amount || 0);
      }
    });

    return Object.entries(months).map(([month, data]) => ({ month, ...data }));
  }, [allBills, paymentTransactions]);

  // ── Product (Project) sales aggregations ────────────────────────
  const productPerformance = useMemo(() => {
    const map: Record<string, { id: string; name: string; type: string; salesCount: number; revenue: number; extra: number; commission: number; expenses: number; netProfit: number }> = {};
    (projects || []).forEach((p: any) => {
      map[p.id] = { id: p.id, name: p.title || "Untitled", type: p.project_type || "Project", salesCount: 0, revenue: 0, extra: 0, commission: 0, expenses: 0, netProfit: 0 };
    });
    (productSales || []).forEach((s: any) => {
      const pid = s.project_id;
      if (!pid || !map[pid]) return;
      const amt = Number(s.amount || 0);
      const ex = Number(s.extra_charges || 0);
      const cm = Number(s.commission_amount || 0);
      const xp = Number(s.sale_expenses || 0);
      map[pid].salesCount += 1;
      map[pid].revenue += amt;
      map[pid].extra += ex;
      map[pid].commission += cm;
      map[pid].expenses += xp;
      map[pid].netProfit += amt + ex - cm - xp;
    });
    return Object.values(map)
      .filter(p => p.salesCount > 0 || p.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue);
  }, [projects, productSales]);

  const totalProductRevenue = productPerformance.reduce((s, p) => s + p.revenue, 0);
  const totalProductProfit = productPerformance.reduce((s, p) => s + p.netProfit, 0);

  // ── Monthly Profit chart (last 6 months) ────────────────────────
  // Profit = product-sale revenue + extras − commission − sale-expenses − general expenses
  const monthlyProfitData = useMemo(() => {
    const months: Record<string, { key: string; label: string; revenue: number; expenses: number; profit: number }> = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleString("default", { month: "short" });
      months[key] = { key, label, revenue: 0, expenses: 0, profit: 0 };
    }
    (productSales || []).forEach((s: any) => {
      if (!s.sale_date) return;
      const d = new Date(s.sale_date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!months[key]) return;
      const amt = Number(s.amount || 0);
      const ex = Number(s.extra_charges || 0);
      const cm = Number(s.commission_amount || 0);
      const xp = Number(s.sale_expenses || 0);
      months[key].revenue += amt + ex;
      months[key].expenses += cm + xp;
      months[key].profit += amt + ex - cm - xp;
    });
    (expenses || []).forEach((e: any) => {
      if (!e.date) return;
      const d = new Date(e.date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!months[key]) return;
      const amt = Number(e.amount || 0);
      months[key].expenses += amt;
      months[key].profit -= amt;
    });
    return Object.values(months);
  }, [productSales, expenses]);

  const netProfitThisMonth = monthlyProfitData[monthlyProfitData.length - 1]?.profit || 0;
  const netProfitPrevMonth = monthlyProfitData[monthlyProfitData.length - 2]?.profit || 0;
  const profitTrendPct = netProfitPrevMonth !== 0
    ? ((netProfitThisMonth - netProfitPrevMonth) / Math.abs(netProfitPrevMonth)) * 100
    : (netProfitThisMonth > 0 ? 100 : 0);

  // ── Lead pipeline ──
  const leadsByStage = useMemo(() => {
    const stageCount: Record<string, number> = {};
    leads.forEach(l => { stageCount[l.stage] = (stageCount[l.stage] || 0) + 1; });
    return Object.entries(stageCount).map(([stage, count]) => ({
      stage, count, color: STAGE_COLORS[stage] || "#94A3B8",
    }));
  }, [leads]);

  // ── Upcoming events (next 7 days) ──
  const upcomingEvents = useMemo(() => {
    const now = new Date();
    const next7 = new Date(now.getTime() + 7 * 86400000);
    return events
      .filter(e => {
        const d = new Date(e.start_time);
        return d >= now && d <= next7 && e.status !== "Cancelled";
      })
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
      .slice(0, 5)
      .map(e => ({
        id: e.id,
        date: formatDateDDMMYYYY(new Date(e.start_time)),
        time: new Date(e.start_time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }),
        title: e.title,
        type: e.type,
        client: e.client_name || "",
        team: e.calendar_event_assignments?.map((a: any) => a.employees?.name).filter(Boolean).join(", ") || "",
      }));
  }, [events]);

  // ── Overdue bills / pending payments ──
  const overduePayments = useMemo(() => {
    return (pendingItems || [])
      .filter(item => item.daysOverdue > 0)
      .map(item => ({
        id: item.id,
        client: item.clientName,
        invoiceNo: item.invoiceNo,
        amount: item.pendingAmount,
        daysOverdue: item.daysOverdue,
        whatsapp: item.clientPhone || "",
      }))
      .slice(0, 5);
  }, [pendingItems]);

  // ── Follow-ups due today ──
  const followUpsDue = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return leads
      .filter(l => (l.next_followup_date === today || l.next_call_date === today) && l.stage !== "Converted" && l.stage !== "Lost")
      .map(l => ({
        id: l.id,
        name: l.name,
        organization: l.organization || "",
        heat: l.heat || "Warm",
        assignedTo: l.employees?.name || "Unassigned",
      }))
      .slice(0, 5);
  }, [leads]);

  // ── Pending Lead Tasks ──
  const pendingTasks = useMemo(() => {
    return tasks
      .filter(t => t.status === "Pending")
      .map(t => {
        const isOverdue = new Date(t.due_date) < new Date(new Date().setHours(0,0,0,0));
        return {
          id: t.id,
          description: t.description,
          leadName: t.leads?.name || "Unknown",
          dueDate: t.due_date,
          isOverdue,
          assignedTo: t.assigned_to || "Unassigned"
        };
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 5);
  }, [tasks]);

  // ── Partner leaderboard ──
  const partnerPerformance = useMemo(() => {
    return partners
      .map(p => ({
        id: p.id,
        name: p.name,
        totalLeads: p.partner_leads?.length || 0,
        totalEarned: p.partner_ledger?.reduce((s: number, e: any) => s + (e.commission_amount || 0), 0) || 0,
        pending: p.partner_ledger?.filter((e: any) => e.status === "Pending").reduce((s: number, e: any) => s + (e.commission_amount || 0), 0) || 0,
      }))
      .sort((a, b) => b.totalLeads - a.totalLeads)
      .slice(0, 5);
  }, [partners]);

  // ── Employees on field ──
  const employeesOnField = useMemo(() => {
    return employees
      .filter(e => e.on_field_today && e.status === "Active")
      .map(e => ({
        id: e.id,
        name: e.name,
        role: e.role,
        clients: "",
      }));
  }, [employees]);

  const { maskAmount } = useMask();
  const kpiIcons = [Wallet, AlertTriangle, Receipt, Wallet, Users, Target, UserCog];

  const filteredTransactions = useMemo(() => {
    return paymentTransactions.filter(t => {
      const q = receivedSearch.toLowerCase().trim();
      const matchesSearch = !q ||
        t.clientName.toLowerCase().includes(q) ||
        t.invoiceNo.toLowerCase().includes(q) ||
        t.transactionId.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q);
      const matchesMode = receivedModeFilter === "all" || t.paymentMode.toLowerCase() === receivedModeFilter.toLowerCase();
      return matchesSearch && matchesMode;
    });
  }, [paymentTransactions, receivedSearch, receivedModeFilter]);

  const filteredTotal = useMemo(() => {
    return filteredTransactions.reduce((s, t) => s + t.amount, 0);
  }, [filteredTransactions]);

  // Expense quick management handlers
  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExpenseForm.title.trim() || !newExpenseForm.amount) {
      toast.error("Please enter expense title and amount");
      return;
    }
    setExpenseSaving(true);
    try {
      const payload = {
        title: newExpenseForm.title.trim(),
        amount: Number(newExpenseForm.amount),
        category: newExpenseForm.category,
        date: newExpenseForm.date || new Date().toISOString().slice(0, 10),
        description: newExpenseForm.description.trim() || null,
      };
      const { data, error } = await supabase.from("expenses").insert([payload]).select().single();
      if (error) throw error;
      setExpenses(prev => [data, ...prev]);
      toast.success(`Expense of ${formatINR(Number(newExpenseForm.amount))} logged!`);
      setNewExpenseForm({
        title: "",
        amount: "",
        category: "Other",
        date: new Date().toISOString().slice(0, 10),
        description: "",
      });
    } catch (err: any) {
      toast.error("Failed to record expense: " + (err.message || err));
    } finally {
      setExpenseSaving(false);
    }
  };

  const handleDeleteExpense = async (expId: string, title: string, amount: number) => {
    if (!window.confirm(`Delete expense "${title}" of ${formatINR(amount)}?`)) return;
    try {
      const { error } = await supabase.from("expenses").delete().eq("id", expId);
      if (error) throw error;
      setExpenses(prev => prev.filter(e => e.id !== expId));
      toast.success("Expense deleted");
    } catch (err: any) {
      toast.error("Failed to delete expense: " + (err.message || err));
    }
  };

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => {
      const q = expenseSearch.toLowerCase().trim();
      const matchesSearch = !q ||
        (e.title || "").toLowerCase().includes(q) ||
        (e.description || "").toLowerCase().includes(q);
      const matchesCat = expenseCatFilter === "all" || (e.category || "").toLowerCase() === expenseCatFilter.toLowerCase();
      return matchesSearch && matchesCat;
    });
  }, [expenses, expenseSearch, expenseCatFilter]);

  const filteredExpensesTotal = useMemo(() => {
    return filteredExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  }, [filteredExpenses]);

  const handleDeleteTransaction = async (tx: any) => {
    if (!window.confirm(`Are you sure you want to delete payment of ${formatINR(tx.amount)} for ${tx.clientName}?`)) return;

    try {
      let affectedClientId: string | null = tx.clientId || null;

      if (tx.paymentHistoryId) {
        const { data: deletedRows, error: pErr } = await supabase
          .from("payment_history")
          .delete()
          .eq("id", tx.paymentHistoryId)
          .select("id");
        if (pErr) {
          throw new Error("Failed to delete payment record: " + pErr.message);
        }
        if (!deletedRows || deletedRows.length === 0) {
          throw new Error("Payment record could not be deleted (permission denied or already removed).");
        }
        setPayments(prev => prev.filter(p => p.id !== tx.paymentHistoryId));
      }

      if (tx.quotationId) {
        const targetQ = quotations.find(q => q.id === tx.quotationId);
        if (targetQ) {
          affectedClientId = affectedClientId || targetQ.client_id || null;
          const currentPaid = Number(targetQ.amount_paid || 0);
          const newPaid = Math.max(0, currentPaid - Number(tx.amount || 0));
          const billTotal = Number(targetQ.grand_total || targetQ.total_amount || 0);
          const newStatus = billTotal > 0 && newPaid >= billTotal - 0.01 ? "Paid" : (newPaid > 0 ? "Partial" : "Overdue");

          const updatePayload: Record<string, any> = {
            amount_paid: newPaid,
            status: newStatus,
          };
          if (newPaid <= 0) {
            updatePayload.received_by_id = null;
            updatePayload.received_by_name = null;
            updatePayload.received_at = null;
          }

          const { data: updatedQ, error: qErr } = await supabase
            .from("quotations")
            .update(updatePayload)
            .eq("id", tx.quotationId)
            .select("id");

          if (qErr) {
            throw new Error("Failed to update bill payment: " + qErr.message);
          }
          if (!updatedQ || updatedQ.length === 0) {
            throw new Error("Bill could not be updated (permission denied or not found).");
          }

          setQuotations(prev => prev.map(q => q.id === tx.quotationId ? {
            ...q,
            ...updatePayload,
          } : q));
        }
      }

      if (affectedClientId) {
        const synced = await syncClientAndBillPayments(affectedClientId);
        if (synced) {
          setClients(prev => prev.map(c => c.id === affectedClientId ? {
            ...c,
            total_billed: synced.totalBilled,
            outstanding: synced.outstanding,
            payment_status: synced.paymentStatus,
          } : c));
        }
      }

      toast.success("Transaction deleted successfully");
    } catch (err: any) {
      toast.error("Failed to delete transaction: " + (err.message || err));
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Dashboard" subtitle={`Welcome back · ${formatDateDDMMYYYY()}`} />
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5 mb-6">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="kpi-card animate-pulse">
              <div className="h-4 w-20 bg-muted rounded mb-3" />
              <div className="h-8 w-16 bg-muted rounded" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const kpiData = [
    { title: "Amount Received", value: maskAmount(formatINRCompact(totalReceived)), hint: "Click for breakdown →", accent: false, onClick: () => setReceivedModalOpen(true) },
    { title: "Amount Pending", value: maskAmount(formatINRCompact(totalOutstanding)), hint: "Click for breakdown →", accent: totalOutstanding > 0, onClick: () => setPendingModalOpen(true) },
    { title: "Total Expenses", value: maskAmount(formatINRCompact(totalExpenses)), hint: "Click to log / view →", accent: false, onClick: () => setExpenseModalOpen(true) },
    { 
      title: "Distributed", 
      value: maskAmount(formatINRCompact(totalEarnedAll > 0 ? totalEarnedAll : totalDistributed)), 
      hint: totalDistributed > 0 ? `Paid: ${formatINRCompact(totalDistributed)} · View all →` : "Employee earnings & payouts →", 
      accent: false, 
      onClick: () => setDistributedModalOpen(true) 
    },
    { title: "Active Leads", value: String(activeLeads), accent: false, onClick: () => navigate("/leads") },
    { title: "Overdue Bills", value: String(overdueQuotations), accent: overdueQuotations > 0, onClick: () => navigate("/quotations") },
    { title: "Active Clients", value: String(activeClients), accent: false, onClick: () => navigate("/clients") },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" subtitle={`Welcome back · ${formatDateDDMMYYYY()}`} />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3.5 mb-6">
        {kpiData.map((k, i) => (
          <KPI
            key={k.title}
            icon={kpiIcons[i] || Wallet}
            label={k.title}
            value={k.value}
            hint={k.hint}
            accent={k.accent}
            onClick={k.onClick}
          />
        ))}
      </div>

      {/* Field Team overview — live tracking + verification + fraud watch */}
      <div className="mb-6">
        <FieldTeamWidget />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="lg:col-span-2 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg">Monthly Revenue</h3>
              <p className="text-xs text-muted-foreground">Billed vs Received — Last 7 months</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded-sm bg-primary" /> Received</div>
              <div className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded-sm bg-muted-foreground/40" /> Billed</div>
            </div>
          </div>
          <div className="h-72">
            {revenueData.some(r => r.billed > 0 || r.received > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 100000).toFixed(0)}L`} />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted))" }}
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }}
                    formatter={(v: number, name: string) => [formatINR(v), name === "received" ? "Received" : "Billed"]}
                  />
                  <Bar dataKey="received" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="billed" fill="hsl(var(--muted-foreground) / 0.35)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                No billing data yet — create your first quotation or bill
              </div>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="font-bold text-lg">Lead Pipeline</h3>
          <p className="text-xs text-muted-foreground mb-2">Current stage breakdown</p>
          {leadsByStage.length > 0 ? (
            <>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={leadsByStage} dataKey="count" nameKey="stage" cx="50%" cy="50%" innerRadius={44} outerRadius={76} paddingAngle={2} strokeWidth={0}>
                      {leadsByStage.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-1">
                {leadsByStage.map((s) => (
                  <div key={s.stage} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: s.color }} />
                      <span className="text-muted-foreground text-xs">{s.stage}</span>
                    </div>
                    <span className="font-semibold text-xs">{s.count}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-52 flex items-center justify-center text-muted-foreground text-sm">
              No leads yet — add your first lead
            </div>
          )}
        </Card>
      </div>

      {/* ── Profit & Product Performance ──────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {/* Monthly Profit chart (modern area chart) */}
        <Card className="lg:col-span-2 p-5 relative overflow-hidden bg-gradient-to-br from-emerald-50 via-card to-card dark:from-emerald-950/20 dark:via-card dark:to-card border-emerald-500/20">
          <div className="absolute -top-20 -right-20 h-56 w-56 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
          <div className="flex items-start justify-between mb-4 relative">
            <div className="flex items-center gap-3">
              <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${netProfitThisMonth >= 0 ? "bg-emerald-500/15 text-emerald-600" : "bg-red-500/15 text-red-600"}`}>
                <PiggyBank className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Monthly Profit</h3>
                <p className="text-xs text-muted-foreground">Last 6 months · revenue − commission − expenses</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold">This month</div>
              <div className={`text-2xl font-extrabold ${netProfitThisMonth >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                <Masked placeholder="₹•••••">{formatINRCompact(netProfitThisMonth)}</Masked>
              </div>
              {netProfitPrevMonth !== 0 && (
                <div className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${profitTrendPct >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                  <ArrowUpRight className={`h-3 w-3 ${profitTrendPct < 0 ? "rotate-90" : ""}`} />
                  {profitTrendPct >= 0 ? "+" : ""}{profitTrendPct.toFixed(1)}% vs prev
                </div>
              )}
            </div>
          </div>
          <div className="h-64 relative">
            {monthlyProfitData.some(m => m.revenue > 0 || m.expenses > 0 || m.profit !== 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyProfitData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.45} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}K`} />
                  <Tooltip
                    cursor={{ stroke: "hsl(var(--border))", strokeWidth: 1 }}
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 10, fontSize: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
                    formatter={(v: number, name: string) => [formatINR(v), name === "profit" ? "Net Profit" : name === "revenue" ? "Revenue" : "Expenses"]}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#3B82F6" strokeWidth={2} fill="url(#revGrad)" />
                  <Area type="monotone" dataKey="profit" stroke="#10B981" strokeWidth={2.5} fill="url(#profitGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-sm">
                <PiggyBank className="h-10 w-10 mb-2 opacity-30" />
                <span>No product sales recorded yet — record sales from any project to see profit trends</span>
              </div>
            )}
          </div>
          <div className="mt-2 flex items-center gap-4 text-[11px]">
            <div className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded-sm bg-emerald-500" /> Net Profit</div>
            <div className="flex items-center gap-1.5"><span className="h-2.5 w-6 rounded-sm bg-blue-500" /> Revenue</div>
          </div>
        </Card>

        {/* Product Performance Leaderboard */}
        <Card className="p-5 relative overflow-hidden bg-gradient-to-br from-indigo-50 via-card to-card dark:from-indigo-950/20 dark:via-card dark:to-card border-indigo-500/20">
          <div className="absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
          <div className="flex items-center justify-between mb-3 relative">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-indigo-500/15 text-indigo-600 flex items-center justify-center"><Package className="h-4 w-4" /></div>
              <div>
                <h3 className="font-bold text-base">Product Performance</h3>
                <p className="text-[11px] text-muted-foreground">By revenue · all-time</p>
              </div>
            </div>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => navigate("/projects")}>View all</Button>
          </div>
          <div className="grid grid-cols-2 gap-2 mb-3 relative">
            <div className="rounded-lg bg-card/50 border border-border/40 p-2.5">
              <div className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Total Revenue</div>
              <div className="text-base font-extrabold text-blue-600 mt-0.5"><Masked placeholder="₹•••••">{formatINRCompact(totalProductRevenue)}</Masked></div>
            </div>
            <div className="rounded-lg bg-card/50 border border-border/40 p-2.5">
              <div className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Total Profit</div>
              <div className={`text-base font-extrabold mt-0.5 ${totalProductProfit >= 0 ? "text-emerald-600" : "text-red-600"}`}><Masked placeholder="₹•••••">{formatINRCompact(totalProductProfit)}</Masked></div>
            </div>
          </div>
          <div className="space-y-2 relative max-h-72 overflow-y-auto">
            {productPerformance.length === 0 ? (
              <div className="h-32 flex flex-col items-center justify-center text-muted-foreground text-xs">
                <ShoppingCart className="h-8 w-8 mb-2 opacity-30" />
                <span>No sales yet</span>
              </div>
            ) : (
              productPerformance.slice(0, 6).map((p, idx) => {
                const maxRev = productPerformance[0].revenue || 1;
                const pct = (p.revenue / maxRev) * 100;
                return (
                  <div
                    key={p.id}
                    onClick={() => navigate(`/projects/${p.id}`)}
                    className="group p-2.5 rounded-lg border border-border/40 hover:border-indigo-500/40 hover:bg-indigo-500/5 transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-bold w-5 h-5 rounded bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">{idx + 1}</span>
                        <span className="text-sm font-semibold truncate group-hover:text-indigo-600 transition-colors">{p.name}</span>
                      </div>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">{p.salesCount} sales</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden mb-1.5">
                      <div className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-muted-foreground">Revenue: <span className="font-bold text-foreground"><Masked placeholder="₹•••">{formatINRCompact(p.revenue)}</Masked></span></span>
                      <span className={`font-bold ${p.netProfit >= 0 ? "text-emerald-600" : "text-red-600"}`}>Profit: <Masked placeholder="₹•••">{formatINRCompact(p.netProfit)}</Masked></span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>

      {/* Multi-column Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {/* Upcoming Events */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base">Upcoming Schedule</h3>
              <p className="text-xs text-muted-foreground">Next 7 days</p>
            </div>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            {upcomingEvents.length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-4">No upcoming events</div>
            )}
            {upcomingEvents.map((e) => (
              <div key={e.id} className="flex items-start gap-3 p-2.5 rounded-lg border border-border hover:bg-muted/40 transition-colors cursor-pointer" onClick={() => navigate("/calendar")}>
                <div className="text-xs font-bold w-14 text-muted-foreground pt-0.5">
                  <div>{e.date}</div>
                  <div className="font-mono">{e.time}</div>
                </div>
                <span className={`h-2 w-2 rounded-full mt-1.5 shrink-0 ${e.type === "Shoot" ? "bg-primary" : e.type === "Meeting" ? "bg-foreground" : "bg-amber-500"}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{e.title}</div>
                  <div className="text-xs text-muted-foreground truncate">{e.client}{e.client && e.team ? " · " : ""}{e.team}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Overdue Payments */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base">Overdue Payments</h3>
              <p className="text-xs text-muted-foreground">Sorted by days overdue</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-primary" />
          </div>
          <div className="space-y-2">
            {overduePayments.length === 0 && (
              <div className="text-sm text-green-600 text-center py-4">🎉 No overdue payments!</div>
            )}
            {overduePayments.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${p.daysOverdue > 30 ? "border-primary/30 bg-primary/5" : "border-border hover:bg-muted/40"}`}
              >
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => navigate("/recovery")}>
                  <div className="text-sm font-semibold truncate"><Masked>{p.client}</Masked></div>
                  <div className="text-xs text-muted-foreground font-mono">{p.invoiceNo}</div>
                </div>
                <div className="text-right shrink-0 flex items-center gap-3">
                  <div className="cursor-pointer" onClick={() => navigate("/recovery")}>
                    <div className="text-sm font-bold text-primary"><Masked placeholder="₹•••••">{formatINRCompact(p.amount)}</Masked></div>
                    <div className={`text-xs font-medium ${p.daysOverdue > 30 ? "text-primary" : "text-muted-foreground"}`}>{p.daysOverdue}d overdue</div>
                  </div>
                  {p.whatsapp && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-green-600 hover:text-green-700 hover:bg-green-50 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        const msg = WA_TEMPLATES.soft(p.client, formatINRCompact(p.amount), p.invoiceNo);
                        window.open(waLink(p.whatsapp, msg), "_blank");
                        toast.success("Soft reminder opened in WhatsApp");
                      }}
                    >
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Follow-ups Due */}
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base">Follow-ups Due Today</h3>
              <p className="text-xs text-muted-foreground">Leads needing attention</p>
            </div>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="space-y-2">
            {followUpsDue.length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-4">No follow-ups due today</div>
            )}
            {followUpsDue.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between p-2.5 rounded-lg border border-border hover:bg-muted/40 transition-colors cursor-pointer"
                onClick={() => navigate("/leads")}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate"><Masked>{f.name}</Masked></div>
                  <div className="text-xs text-muted-foreground truncate"><Masked>{f.organization}</Masked></div>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <div className={`text-xs font-semibold px-1.5 py-0.5 rounded ${f.heat === "Hot" ? "bg-red-100 text-red-700" : f.heat === "Warm" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-700"}`}>{f.heat}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{f.assignedTo}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Pending Tasks */}
        <Card className="p-5 lg:col-span-3 xl:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base">Pending Tasks</h3>
              <p className="text-xs text-muted-foreground">Individual lead actions</p>
            </div>
            <Zap className="h-4 w-4 text-amber-500" />
          </div>
          <div className="space-y-2">
            {pendingTasks.length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-4">No pending tasks</div>
            )}
            {pendingTasks.map((t) => (
              <div
                key={t.id}
                className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${t.isOverdue ? "border-red-100 bg-red-50/50" : "border-border hover:bg-muted/40"}`}
                onClick={() => navigate("/leads")}
              >
                <div className="min-w-0 flex-1 cursor-pointer">
                  <div className={`text-sm font-semibold truncate ${t.isOverdue ? "text-red-700" : ""}`}>{t.description}</div>
                  <div className="text-xs text-muted-foreground truncate">{t.leadName}</div>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <div className={`text-[10px] font-bold ${t.isOverdue ? "text-red-600" : "text-muted-foreground"}`}>{formatDateDDMMYYYY(new Date(t.dueDate))}</div>
                  <div className="text-[10px] text-muted-foreground">{t.assignedTo}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Row: Partners + Employees on Field */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg">Partner Leaderboard</h3>
              <p className="text-xs text-muted-foreground">Top referral partners</p>
            </div>
            <TrendingUp className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-3">
            {partnerPerformance.length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-4">No partners yet</div>
            )}
            {partnerPerformance.map((p, i) => {
              const medals = ["🥇", "🥈", "🥉"];
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-3 p-4 rounded-lg border border-border hover:shadow-sm transition-shadow cursor-pointer"
                  onClick={() => navigate("/partners")}
                >
                  <div className="text-2xl">{medals[i] || `#${i + 1}`}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold truncate"><Masked>{p.name}</Masked></div>
                    <div className="text-xs text-muted-foreground">{p.totalLeads} leads referred</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-sm text-primary"><Masked placeholder="₹•••••">{formatINRCompact(p.totalEarned)}</Masked></div>
                    {p.pending > 0 && <div className="text-[10px] text-amber-600">{formatINRCompact(p.pending)} pending</div>}
                    {p.pending === 0 && <div className="text-[10px] text-muted-foreground">all settled</div>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-lg">Employees On Field</h3>
              <p className="text-xs text-muted-foreground">Currently active today</p>
            </div>
            <UserCog className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="space-y-3">
            {employeesOnField.length === 0 && (
              <div className="text-sm text-muted-foreground text-center py-4">No employees on field today</div>
            )}
            {employeesOnField.map((e) => (
              <div
                key={e.id}
                className="flex items-center gap-3 p-4 rounded-lg border border-border hover:shadow-sm transition-shadow cursor-pointer"
                onClick={() => navigate("/employees")}
              >
                <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
                  {e.name.split(" ").map((n: string) => n[0]).join("")}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate"><Masked>{e.name}</Masked></div>
                  <div className="text-xs text-muted-foreground">{e.role}</div>
                </div>
                <div className="text-right">
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Amount Received Breakdown Modal */}
      <Dialog open={receivedModalOpen} onOpenChange={setReceivedModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col p-0 border border-border shadow-xl">
          <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                  <Wallet className="h-5 w-5 text-primary" />
                  Amount Received Breakdown
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1">
                  Complete breakdown of all received payment transactions summing up to the total received amount.
                </DialogDescription>
              </div>
              <div className="sm:text-right bg-background p-3 rounded-lg border border-border shadow-sm">
                <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Received</div>
                <div className="text-2xl font-black text-green-600">
                  <Masked placeholder="₹•••••">{formatINR(totalReceived)}</Masked>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-6 space-y-4 flex-1 overflow-y-auto">
            {/* Search & Mode Filter */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/40 p-3 rounded-lg border border-border">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search client, invoice, txn ID..."
                  className="pl-9 h-9 text-xs bg-background"
                  value={receivedSearch}
                  onChange={(e) => setReceivedSearch(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">Payment Mode:</span>
                <select
                  className="h-9 px-3 text-xs rounded-md border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                  value={receivedModeFilter}
                  onChange={(e) => setReceivedModeFilter(e.target.value)}
                >
                  <option value="all">All Payment Modes</option>
                  <option value="UPI">UPI / GPay / PhonePe</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer / NEFT</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>
            </div>

            {/* Transactions Table */}
            <div className="rounded-lg border border-border overflow-hidden shadow-sm">
              <Table>
                <TableHeader className="bg-muted/60">
                  <TableRow>
                    <TableHead className="text-xs font-bold text-foreground">Date</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Client Name</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Invoice / Ref #</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Mode</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Txn ID / Details</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-right">Amount Received</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-center w-16">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTransactions.length > 0 ? (
                    filteredTransactions.map((tx) => (
                      <TableRow key={tx.id} className="hover:bg-muted/30 text-xs">
                        <TableCell className="font-mono text-muted-foreground whitespace-nowrap font-medium">
                          {tx.date ? formatDateDDMMYYYY(new Date(tx.date)) : "—"}
                        </TableCell>
                        <TableCell className="font-bold text-foreground">
                          {tx.clientName}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-medium">
                          {tx.invoiceNo}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] font-semibold uppercase tracking-wider bg-background">
                            {tx.paymentMode}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground max-w-[220px] truncate" title={tx.notes || tx.transactionId || tx.chequeNo}>
                          {tx.transactionId ? `Txn: ${tx.transactionId}` : tx.chequeNo ? `Cheque: ${tx.chequeNo}` : tx.notes || "Direct Payment"}
                        </TableCell>
                        <TableCell className="text-right font-extrabold text-green-600 text-sm">
                          <Masked placeholder="₹•••••">+{formatINR(tx.amount)}</Masked>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                            title="Delete this duplicate or invalid transaction"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteTransaction(tx);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-xs">
                        No received transactions found matching your filter.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Verification Footer Banner */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-3.5 bg-green-50 text-green-950 rounded-lg border border-green-200 text-xs shadow-xs">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4.5 w-4.5 text-green-600 shrink-0" />
                <span>Showing <strong>{filteredTransactions.length}</strong> transaction(s) summing up to:</span>
              </div>
              <div className="font-black text-base text-green-700">
                <Masked placeholder="₹•••••">{formatINR(filteredTotal)}</Masked>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Amount Pending Breakdown Modal ── */}
      <Dialog open={pendingModalOpen} onOpenChange={setPendingModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col p-0 border border-border shadow-xl">
          <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                  <Clock className="h-5 w-5 text-amber-600" />
                  Amount Pending Breakdown
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1">
                  Complete breakdown of all outstanding invoices, unpaid quotations, and client dues.
                </DialogDescription>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-background p-3 rounded-lg border border-border shadow-sm text-right">
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Pending</div>
                  <div className="text-2xl font-black text-amber-600">
                    <Masked placeholder="₹•••••">{formatINR(totalOutstanding)}</Masked>
                  </div>
                </div>
                <Button 
                  size="sm" 
                  variant="outline" 
                  className="hidden sm:flex items-center gap-1.5 text-xs font-semibold"
                  onClick={() => {
                    setPendingModalOpen(false);
                    navigate("/recovery");
                  }}
                >
                  Recovery Hub <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-6 space-y-4 flex-1 overflow-y-auto">
            {/* Quick Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-muted/40 p-2.5 rounded-lg border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Total Items</div>
                <div className="text-lg font-bold mt-0.5">{pendingItems?.length || 0}</div>
              </div>
              <div className="bg-muted/40 p-2.5 rounded-lg border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Overdue Items</div>
                <div className="text-lg font-bold text-red-600 mt-0.5">
                  {(pendingItems || []).filter(i => i.daysOverdue > 0).length}
                </div>
              </div>
              <div className="bg-muted/40 p-2.5 rounded-lg border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Partial Payments</div>
                <div className="text-lg font-bold text-amber-600 mt-0.5">
                  {(pendingItems || []).filter(i => i.amountPaid > 0).length}
                </div>
              </div>
              <div className="bg-muted/40 p-2.5 rounded-lg border border-border">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Critical (30+ days)</div>
                <div className="text-lg font-bold text-primary mt-0.5">
                  {(pendingItems || []).filter(i => i.daysOverdue > 30).length}
                </div>
              </div>
            </div>

            {/* Search & Type Filter */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/40 p-3 rounded-lg border border-border">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search client, invoice, ref..."
                  className="pl-9 h-9 text-xs bg-background"
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">Filter:</span>
                <select
                  className="h-9 px-3 text-xs rounded-md border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                  value={pendingFilter}
                  onChange={(e) => setPendingFilter(e.target.value)}
                >
                  <option value="all">All Pending ({pendingItems?.length || 0})</option>
                  <option value="overdue">Overdue Only</option>
                  <option value="partial">Partial Paid</option>
                  <option value="bill">Bills Only</option>
                  <option value="quotation">Quotations Only</option>
                  <option value="dues">Direct Client Dues</option>
                </select>
              </div>
            </div>

            {/* Pending Table */}
            <div className="rounded-lg border border-border overflow-hidden shadow-sm">
              <Table>
                <TableHeader className="bg-muted/60">
                  <TableRow>
                    <TableHead className="text-xs font-bold text-foreground">Date</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Client Name</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Invoice / Ref #</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Due Date</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-right">Total</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-right">Paid</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-right text-amber-600">Pending</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-center">Status</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-center w-20">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPendingItems.length > 0 ? (
                    filteredPendingItems.map((item) => (
                      <TableRow key={item.id} className="hover:bg-muted/30 text-xs">
                        <TableCell className="font-mono text-muted-foreground whitespace-nowrap font-medium">
                          {item.date ? formatDateDDMMYYYY(new Date(item.date)) : "—"}
                        </TableCell>
                        <TableCell className="font-semibold text-foreground max-w-[140px] truncate">
                          <Masked>{item.clientName}</Masked>
                        </TableCell>
                        <TableCell className="font-mono">
                          <div className="font-medium text-foreground">{item.invoiceNo}</div>
                          <Badge variant="outline" className={`text-[9px] px-1 py-0 mt-0.5 ${item.type === 'Bill' ? 'bg-blue-50 text-blue-700 border-blue-200' : item.type === 'Quotation' ? 'bg-purple-50 text-purple-700 border-purple-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                            {item.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs whitespace-nowrap">
                          {item.dueDate ? formatDateDDMMYYYY(new Date(item.dueDate)) : "—"}
                        </TableCell>
                        <TableCell className="font-bold text-right font-mono">
                          <Masked placeholder="₹•••••">{formatINR(item.totalAmount)}</Masked>
                        </TableCell>
                        <TableCell className="text-right font-mono text-green-600 font-semibold">
                          <Masked placeholder="₹•••••">{formatINR(item.amountPaid)}</Masked>
                        </TableCell>
                        <TableCell className="font-black text-right font-mono text-amber-600">
                          <Masked placeholder="₹•••••">{formatINR(item.pendingAmount)}</Masked>
                        </TableCell>
                        <TableCell className="text-center whitespace-nowrap">
                          {item.daysOverdue > 0 ? (
                            <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200 text-[10px] font-bold">
                              {item.daysOverdue}d overdue
                            </Badge>
                          ) : item.amountPaid > 0 ? (
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200 text-[10px]">
                              Partial
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 text-[10px]">
                              {item.status}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1">
                            {item.clientPhone && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-green-600 hover:bg-green-50"
                                title="Send WhatsApp Reminder"
                                onClick={() => {
                                  const msg = `Hi ${item.clientName}, gentle reminder regarding pending balance of ${formatINR(item.pendingAmount)} for ${item.invoiceNo}. Please clear the due payment at your earliest convenience. Thank you!`;
                                  window.open(waLink(item.clientPhone || "", msg), "_blank");
                                }}
                              >
                                <Send className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-primary hover:bg-primary/10"
                              title="Go to Recovery Hub"
                              onClick={() => {
                                setPendingModalOpen(false);
                                navigate("/recovery");
                              }}
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8 text-muted-foreground text-xs">
                        {pendingSearch || pendingFilter !== "all" 
                          ? "No matching pending records found." 
                          : "No pending amounts — all clear! 🎉"}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="p-4 border-t border-border bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-muted-foreground">
              Showing <strong>{filteredPendingItems.length}</strong> of {pendingItems?.length || 0} pending item(s)
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <span className="text-xs text-muted-foreground mr-2 font-medium">Filtered Pending:</span>
                <span className="font-black text-base text-amber-600">
                  <Masked placeholder="₹•••••">{formatINR(totalPendingFiltered)}</Masked>
                </span>
              </div>
              <Button
                size="sm"
                className="text-xs font-semibold gap-1.5"
                onClick={() => {
                  setPendingModalOpen(false);
                  navigate("/recovery");
                }}
              >
                Go to Recovery Hub <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Expenses Management & Quick Entry Modal ── */}
      <Dialog open={expenseModalOpen} onOpenChange={setExpenseModalOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0 border border-border shadow-xl">
          <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                  <Receipt className="h-5 w-5 text-red-600" />
                  Expenses Manager & Quick Entry
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1">
                  Log business expenses or review and manage operational and project expenditure.
                </DialogDescription>
              </div>
              <div className="sm:text-right bg-background p-3 rounded-lg border border-border shadow-sm">
                <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Expenses</div>
                <div className="text-2xl font-black text-red-600">
                  <Masked placeholder="₹•••••">{formatINR(totalExpenses)}</Masked>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-6 space-y-6 flex-1 overflow-y-auto">
            {/* Quick Add Expense Card */}
            <div className="bg-muted/30 border border-border/80 rounded-xl p-4 shadow-xs">
              <div className="flex items-center gap-2 mb-3 font-semibold text-sm text-foreground">
                <Plus className="h-4 w-4 text-primary" />
                <span>Log New Expense</span>
              </div>
              <form onSubmit={handleCreateExpense} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5 space-y-1">
                    <Label className="text-xs font-semibold">Expense Title *</Label>
                    <Input
                      placeholder="e.g. Office Rent, Petrol, Adobe Creative Cloud"
                      className="h-9 text-xs"
                      value={newExpenseForm.title}
                      onChange={(e) => setNewExpenseForm({ ...newExpenseForm, title: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <Label className="text-xs font-semibold">Amount (₹) *</Label>
                    <Input
                      type="number"
                      placeholder="0.00"
                      className="h-9 text-xs"
                      value={newExpenseForm.amount}
                      onChange={(e) => setNewExpenseForm({ ...newExpenseForm, amount: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-4 space-y-1">
                    <Label className="text-xs font-semibold">Category</Label>
                    <select
                      className="w-full h-9 px-3 text-xs rounded-md border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                      value={newExpenseForm.category}
                      onChange={(e) => setNewExpenseForm({ ...newExpenseForm, category: e.target.value })}
                    >
                      <option value="Salary">Salary</option>
                      <option value="Rent">Rent</option>
                      <option value="Software">Software & Tools</option>
                      <option value="Marketing">Marketing & Ads</option>
                      <option value="Hardware">Hardware & Equipment</option>
                      <option value="Travel">Travel & Fuel</option>
                      <option value="Food">Food & Refreshments</option>
                      <option value="Office">Office Supplies</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4 space-y-1">
                    <Label className="text-xs font-semibold">Date</Label>
                    <Input
                      type="date"
                      className="h-9 text-xs"
                      value={newExpenseForm.date}
                      onChange={(e) => setNewExpenseForm({ ...newExpenseForm, date: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-6 space-y-1">
                    <Label className="text-xs font-semibold">Description / Notes (Optional)</Label>
                    <Input
                      placeholder="e.g. Paid via UPI for team lunch / fuel"
                      className="h-9 text-xs"
                      value={newExpenseForm.description}
                      onChange={(e) => setNewExpenseForm({ ...newExpenseForm, description: e.target.value })}
                    />
                  </div>

                  <div className="sm:col-span-2 flex items-end">
                    <Button
                      type="submit"
                      disabled={expenseSaving}
                      className="w-full h-9 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {expenseSaving ? "Logging..." : "Log Expense"}
                    </Button>
                  </div>
                </div>
              </form>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/40 p-3 rounded-lg border border-border">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search expenses by title or note..."
                  className="pl-9 h-9 text-xs bg-background"
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">Category:</span>
                <select
                  className="h-9 px-3 text-xs rounded-md border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                  value={expenseCatFilter}
                  onChange={(e) => setExpenseCatFilter(e.target.value)}
                >
                  <option value="all">All Categories</option>
                  <option value="Salary">Salary</option>
                  <option value="Rent">Rent</option>
                  <option value="Software">Software</option>
                  <option value="Marketing">Marketing</option>
                  <option value="Hardware">Hardware</option>
                  <option value="Travel">Travel</option>
                  <option value="Food">Food</option>
                  <option value="Office">Office</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {/* Expenses Table */}
            <div className="rounded-lg border border-border overflow-hidden shadow-sm">
              <Table>
                <TableHeader className="bg-muted/60">
                  <TableRow>
                    <TableHead className="text-xs font-bold text-foreground">Date</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Expense Title</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Category</TableHead>
                    <TableHead className="text-xs font-bold text-foreground">Description / Note</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-right">Amount</TableHead>
                    <TableHead className="text-xs font-bold text-foreground text-center w-16">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredExpenses.length > 0 ? (
                    filteredExpenses.map((exp: any) => (
                      <TableRow key={exp.id} className="hover:bg-muted/30 text-xs">
                        <TableCell className="font-mono text-muted-foreground whitespace-nowrap font-medium">
                          {exp.date ? formatDateDDMMYYYY(new Date(exp.date)) : "—"}
                        </TableCell>
                        <TableCell className="font-bold text-foreground">
                          {exp.title}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] font-semibold tracking-wider bg-background">
                            {exp.category || "Other"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground max-w-[220px] truncate" title={exp.description || ""}>
                          {exp.description || "—"}
                        </TableCell>
                        <TableCell className="text-right font-extrabold text-red-600 text-sm">
                          <Masked placeholder="₹•••••">-{formatINR(Number(exp.amount || 0))}</Masked>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive hover:bg-destructive/10"
                            title="Delete this expense record"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteExpense(exp.id, exp.title, Number(exp.amount));
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-xs">
                        No expense records found. Use the form above to record your first expense.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Expenses Summary Banner */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-3.5 bg-red-50 text-red-950 rounded-lg border border-red-200 text-xs shadow-xs">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4.5 w-4.5 text-red-600 shrink-0" />
                <span>Showing <strong>{filteredExpenses.length}</strong> expense record(s) summing up to:</span>
              </div>
              <div className="font-black text-base text-red-700">
                <Masked placeholder="₹•••••">{formatINR(filteredExpensesTotal)}</Masked>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Distributed (Salary) Breakdown Modal ── */}
      <Dialog open={distributedModalOpen} onOpenChange={setDistributedModalOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col p-0 border border-border shadow-xl">
          <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                  <Users className="h-5 w-5 text-orange-500" />
                  Distributed — Employee Disbursements
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-1">
                  All salary and payment disbursements made to employees, searchable and filterable.
                </DialogDescription>
              </div>
              <div className="flex gap-3">
                <div className="sm:text-right bg-background p-3 rounded-lg border border-border shadow-sm">
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Earned</div>
                  <div className="text-2xl font-black text-emerald-600">
                    <Masked placeholder="₹•••••">{formatINR(totalEarnedAll)}</Masked>
                  </div>
                </div>
                <div className="sm:text-right bg-background p-3 rounded-lg border border-border shadow-sm">
                  <div className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Total Distributed</div>
                  <div className="text-2xl font-black text-orange-600">
                    <Masked placeholder="₹•••••">{formatINR(totalDistributed)}</Masked>
                  </div>
                </div>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-6 space-y-4 flex-1 overflow-y-auto">
            {/* View switcher: Employee Earnings vs Disbursement History */}
            <div className="flex items-center justify-between border-b border-border pb-2 gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 bg-muted/70 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setDistTab("earnings")}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                    distTab === "earnings"
                      ? "bg-background text-emerald-700 shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Users className="h-3.5 w-3.5 text-emerald-600" />
                  Employee Earnings ({distByEmployee.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDistTab("disbursements")}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                    distTab === "disbursements"
                      ? "bg-background text-orange-700 shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Receipt className="h-3.5 w-3.5 text-orange-600" />
                  Disbursement History ({salaryPayments.length})
                </button>
              </div>

              <div className="text-xs text-muted-foreground">
                {distTab === "earnings" ? (
                  <span>Earnings calculated directly from employee work logs</span>
                ) : (
                  <span>Recorded payment transactions from salary ledger</span>
                )}
              </div>
            </div>

            {/* Employee summary pills */}
            {distByEmployee.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {distByEmployee.slice(0, 8).map(emp => (
                  <button
                    key={emp.id}
                    onClick={() => setDistEmpFilter(distEmpFilter === emp.id ? "all" : emp.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
                      distEmpFilter === emp.id
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-background border-border hover:border-emerald-400 hover:bg-emerald-50"
                    }`}
                  >
                    <span className="h-4 w-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[9px] font-bold">
                      {emp.name.charAt(0)}
                    </span>
                    {emp.name.split(" ")[0]}
                    <span className="opacity-70">·</span>
                    <Masked placeholder="₹•••">{formatINRCompact(emp.totalEarned > 0 ? emp.totalEarned : emp.totalPaid)}</Masked>
                  </button>
                ))}
                {distEmpFilter !== "all" && (
                  <button
                    onClick={() => setDistEmpFilter("all")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-semibold border border-dashed border-emerald-500 text-emerald-700 hover:bg-emerald-50"
                  >
                    Clear filter ×
                  </button>
                )}
              </div>
            )}

            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-muted/40 p-3 rounded-lg border border-border">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search employee, role, reference..."
                  className="pl-9 h-9 text-xs bg-background"
                  value={distSearch}
                  onChange={(e) => setDistSearch(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-muted-foreground font-medium whitespace-nowrap">Employee:</span>
                <select
                  className="h-9 px-3 text-xs rounded-md border border-input bg-background font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  value={distEmpFilter}
                  onChange={(e) => setDistEmpFilter(e.target.value)}
                >
                  <option value="all">All Employees ({distByEmployee.length})</option>
                  {distByEmployee.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({formatINRCompact(emp.totalEarned)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tab 1: Employee Earnings Table */}
            {distTab === "earnings" ? (
              <div className="rounded-lg border border-border overflow-hidden shadow-sm">
                <Table>
                  <TableHeader className="bg-muted/60">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-foreground">Employee</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Role</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Status</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-center">Work Logs</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Total Earned</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Paid / Distributed</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Balance</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDistEmployees.length > 0 ? (
                      filteredDistEmployees.map(emp => {
                        const balance = emp.totalEarned - emp.totalPaid;
                        return (
                          <TableRow key={emp.id} className="hover:bg-muted/30 text-xs">
                            <TableCell className="font-bold text-foreground">
                              <div className="flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                                  {emp.name.charAt(0)}
                                </div>
                                <Masked>{emp.name}</Masked>
                              </div>
                            </TableCell>
                            <TableCell className="text-muted-foreground text-[11px]">
                              {emp.role}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={emp.status === "Active" ? "outline" : "secondary"}
                                className={`text-[10px] font-semibold ${
                                  emp.status === "Active" ? "border-emerald-300 text-emerald-700 bg-emerald-50" : ""
                                }`}
                              >
                                {emp.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center font-mono text-muted-foreground">
                              {emp.workLogsCount}
                            </TableCell>
                            <TableCell className="text-right font-black text-emerald-600 text-sm">
                              <Masked placeholder="₹•••••">{formatINR(emp.totalEarned)}</Masked>
                            </TableCell>
                            <TableCell className="text-right font-semibold text-orange-600 text-sm">
                              <Masked placeholder="₹•••••">{formatINR(emp.totalPaid)}</Masked>
                            </TableCell>
                            <TableCell className={`text-right font-extrabold text-sm ${balance > 0 ? "text-amber-600" : "text-muted-foreground"}`}>
                              <Masked placeholder="₹•••••">{formatINR(balance)}</Masked>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] px-2.5 font-medium hover:border-emerald-500 hover:text-emerald-700"
                                onClick={() => navigate("/employees")}
                              >
                                View in Employees →
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-xs">
                          No employees found matching your search or filter.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>

                  {/* Prominent Sticky Table Footer with Calculated Totals */}
                  <TableFooter className="bg-emerald-50/80 border-t-2 border-emerald-500 font-bold sticky bottom-0 z-10 shadow-xs">
                    <TableRow className="text-xs">
                      <TableCell colSpan={3} className="font-extrabold text-foreground">
                        Calculated Total ({filteredDistEmployees.length} Employees)
                      </TableCell>
                      <TableCell className="text-center font-mono font-bold text-foreground">
                        {filteredDistEmployees.reduce((s, e) => s + e.workLogsCount, 0)} logs
                      </TableCell>
                      <TableCell className="text-right font-black text-emerald-700 text-sm">
                        <Masked placeholder="₹•••••">{formatINR(filteredDistEmployees.reduce((s, e) => s + e.totalEarned, 0))}</Masked>
                      </TableCell>
                      <TableCell className="text-right font-semibold text-orange-700 text-sm">
                        <Masked placeholder="₹•••••">{formatINR(filteredDistEmployees.reduce((s, e) => s + e.totalPaid, 0))}</Masked>
                      </TableCell>
                      <TableCell className="text-right font-black text-amber-700 text-sm">
                        <Masked placeholder="₹•••••">{formatINR(filteredDistEmployees.reduce((s, e) => s + (e.totalEarned - e.totalPaid), 0))}</Masked>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground text-[11px]">
                        Calculated Sum
                      </TableCell>
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            ) : (
              /* Tab 2: Payments Table */
              <div className="rounded-lg border border-border overflow-hidden shadow-sm">
                <Table>
                  <TableHeader className="bg-muted/60">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-foreground">Payment Date</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Employee</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Role</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Month / Period</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Method</TableHead>
                      <TableHead className="text-xs font-bold text-foreground">Reference</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Total Earned</TableHead>
                      <TableHead className="text-xs font-bold text-foreground text-right">Amount Paid</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDistPayments.length > 0 ? (
                      filteredDistPayments.map((p: any) => (
                        <TableRow key={p.id} className="hover:bg-muted/30 text-xs">
                          <TableCell className="font-mono text-muted-foreground whitespace-nowrap font-medium">
                            {p.payment_date ? formatDateDDMMYYYY(new Date(p.payment_date)) : "—"}
                          </TableCell>
                          <TableCell className="font-bold text-foreground">
                            <Masked>{p.employees?.name || "Unknown"}</Masked>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-[11px]">
                            {p.employees?.role || "—"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-semibold bg-background">
                              {p.month_label || `Month ${p.month || "—"}`}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[10px] font-semibold uppercase tracking-wider bg-background">
                              {p.payment_method || "Cash"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground max-w-[160px] truncate font-mono text-[11px]" title={p.reference || ""}>
                            {p.reference || "—"}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-600 text-sm">
                            <Masked placeholder="₹•••••">{formatINR(totalEarnedByEmployee[p.employee_id] || 0)}</Masked>
                          </TableCell>
                          <TableCell className="text-right font-extrabold text-orange-600 text-sm">
                            <Masked placeholder="₹•••••">-{formatINR(Number(p.amount_paid || 0))}</Masked>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-xs">
                          <div className="space-y-2">
                            <p>{salaryPayments.length === 0
                              ? "No salary disbursements recorded yet. Pay employees from the Employees page."
                              : "No records match your search or filter."}</p>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 text-xs font-semibold text-orange-600 border-orange-200 hover:bg-orange-50"
                              onClick={() => navigate("/employees")}
                            >
                              Go to Employees Page →
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          {/* DOCKED FOOTER - ALWAYS VISIBLE AT BOTTOM OF MODAL */}
          <div className="p-3.5 bg-emerald-50 text-emerald-950 border-t border-emerald-200 text-xs shadow-xs flex flex-col sm:flex-row items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
              <span>
                {distTab === "earnings" ? (
                  <>Showing <strong>{filteredDistEmployees.length}</strong> employee(s)</>
                ) : (
                  <>Showing <strong>{filteredDistPayments.length}</strong> disbursement(s)</>
                )}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[10px] uppercase font-bold tracking-wider text-emerald-800">Calculated Total Earned</div>
                <div className="font-black text-base text-emerald-700">
                  <Masked placeholder="₹•••••">{formatINR(totalEarnedAll)}</Masked>
                </div>
              </div>
              <div className="w-px h-8 bg-emerald-300" />
              <div className="text-right">
                <div className="text-[10px] uppercase font-bold tracking-wider text-orange-700">Total Distributed</div>
                <div className="font-black text-base text-orange-700">
                  <Masked placeholder="₹•••••">{formatINR(totalDistributed)}</Masked>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Dashboard;
