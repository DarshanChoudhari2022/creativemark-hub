import { supabase } from "@/lib/supabase";

/**
 * Normalizes an invoice or reference number by removing whitespace, dashes, and underscores.
 */
export function normKey(str?: string): string {
  return (str || "").replace(/[\s\-_]/g, "").toLowerCase();
}

/**
 * Determines if a quotation document is an invoice / bill.
 */
export function isBill(q: any): boolean {
  if (!q) return false;
  return (
    q.type === "Bill" ||
    q.is_bill === true ||
    Boolean((q.quote_number || q.quotation_number || "").startsWith("BL-"))
  );
}

/**
 * Returns the effective amount paid for a bill.
 * If paymentHistory is provided, checks matching transactions from payment history.
 */
export function getBillPaidAmount(q: any, paymentHistory?: any[]): number {
  if (!q) return 0;
  const directPaid = Number(q.amount_paid || 0);
  const total = Number(q.grand_total || q.total_amount || 0);

  if (paymentHistory && paymentHistory.length > 0) {
    const qInv = normKey(q.quote_number || q.quotation_number);
    const matching = paymentHistory.filter((p: any) => {
      const pInv = normKey(p.invoice_no);
      if (pInv && qInv && pInv === qInv) return true;
      return false;
    });
    const historySum = matching.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (historySum > 0) {
      return Math.max(directPaid, historySum);
    }
  }

  if (q.status === "Paid" && directPaid <= 0) {
    return total;
  }
  return directPaid;
}

/**
 * Returns the remaining balance for a bill.
 * Balance is always Math.max(0, total - paid). Never force 0 if paid < total!
 */
export function getBillBalance(q: any, paymentHistory?: any[]): number {
  if (!q) return 0;
  const total = Number(q.grand_total || q.total_amount || 0);
  const paid = getBillPaidAmount(q, paymentHistory);
  return Math.max(0, total - paid);
}

/**
 * Returns the true status of a bill:
 * - If paid >= total - 0.01: "Paid"
 * - If paid > 0: "Partial"
 * - Otherwise: preserves original status unless it was improperly set to "Paid"
 */
export function getBillStatus(q: any, paymentHistory?: any[]): string {
  if (!q) return "Sent";
  const total = Number(q.grand_total || q.total_amount || 0);
  const paid = getBillPaidAmount(q, paymentHistory);
  if (total > 0 && paid >= total - 0.01) return "Paid";
  if (paid > 0) return "Partial";
  if (q.status === "Paid") return "Partial";
  return q.status || "Sent";
}

export interface UnifiedTransaction {
  id: string;
  paymentHistoryId: string | null;
  quotationId: string | null;
  date: string;
  clientName: string;
  clientId?: string | null;
  invoiceNo: string;
  amount: number;
  paymentMode: string;
  transactionId: string;
  chequeNo: string;
  notes: string;
  isStandalone?: boolean;
}

export interface UnifiedRevenueSummary {
  allBills: any[];
  totalBilled: number;
  totalReceived: number;
  totalOutstanding: number;
  paymentTransactions: UnifiedTransaction[];
}

/**
 * Single source of truth calculation for Revenue & Received amounts.
 * Matches bills and payments identically across Dashboard, Financials, and Client pages.
 */
export function calculateUnifiedRevenue(
  quotations: any[] = [],
  paymentHistory: any[] = [],
  clients: any[] = []
): UnifiedRevenueSummary {
  const clientMap = new Map<string, string>();
  (clients || []).forEach((c: any) => {
    if (c.id) clientMap.set(c.id, c.name || c.organization || "Client");
  });

  // Filter valid active bills
  const allBills = (quotations || []).filter(
    (q) => isBill(q) && q.status !== "Cancelled" && q.status !== "Draft"
  );

  const totalBilled = allBills.reduce(
    (acc, q) => acc + Number(q.grand_total || q.total_amount || 0),
    0
  );

  // Group payment_history by normalized invoice number
  const payHistoryByInvoice = new Map<string, any[]>();
  (paymentHistory || []).forEach((p: any) => {
    const inv = normKey(p.invoice_no);
    if (inv) {
      const list = payHistoryByInvoice.get(inv) || [];
      list.push(p);
      payHistoryByInvoice.set(inv, list);
    }
  });

  const txns: UnifiedTransaction[] = [];
  const seenBillInvoices = new Set<string>();

  // Process all bills
  allBills.forEach((q: any) => {
    const invNum = normKey(q.quote_number || q.quotation_number);
    if (invNum) seenBillInvoices.add(invNum);

    const paid = getBillPaidAmount(q, paymentHistory);
    if (paid > 0) {
      const history = invNum ? payHistoryByInvoice.get(invNum) : null;

      if (history && history.length > 0) {
        // Use detailed payment history transactions for this bill
        history.forEach((p) => {
          txns.push({
            id: p.id || `p-${q.id}-${p.amount}`,
            paymentHistoryId: p.id || null,
            quotationId: q.id,
            date: p.date || p.created_at || q.date || "",
            clientName:
              clientMap.get(q.client_id) ||
              q.client_name ||
              p.client_name ||
              "Client",
            clientId: q.client_id || p.client_id || null,
            invoiceNo: q.quote_number || q.quotation_number || "Bill",
            amount: Number(p.amount || 0),
            paymentMode: p.payment_mode || p.paymentMode || q.payment_mode || "UPI",
            transactionId: p.transaction_id || "",
            chequeNo: p.cheque_no || "",
            notes:
              p.notes ||
              (q.received_by_name ? `Received by ${q.received_by_name}` : `Bill payment against ${q.quote_number || q.quotation_number}`),
          });
        });
      } else {
        // Direct bill payment record
        txns.push({
          id: `q-${q.id}`,
          paymentHistoryId: null,
          quotationId: q.id,
          date: q.received_at || q.date || q.created_at || "",
          clientName: clientMap.get(q.client_id) || q.client_name || "Client",
          clientId: q.client_id || null,
          invoiceNo: q.quote_number || q.quotation_number || "Bill",
          amount: paid,
          paymentMode: q.payment_mode || "Cash",
          transactionId: "",
          chequeNo: "",
          notes: q.received_by_name
            ? `Received by ${q.received_by_name}`
            : `Bill payment against ${q.quote_number || q.quotation_number}`,
        });
      }
    }
  });

  // Also include any standalone payments in payment_history that do not correspond to any known bill
  (paymentHistory || []).forEach((p: any) => {
    const pInv = normKey(p.invoice_no);
    const pAmt = Number(p.amount || 0);
    // If not matched to any known bill invoice and has amount > 0
    if (pAmt > 0 && (!pInv || !seenBillInvoices.has(pInv))) {
      txns.push({
        id: p.id || `standalone-${Math.random()}`,
        paymentHistoryId: p.id || null,
        quotationId: null,
        date: p.date || p.created_at || "",
        clientName: clientMap.get(p.client_id) || p.client_name || "Client",
        clientId: p.client_id || null,
        invoiceNo: p.invoice_no || "Payment Record",
        amount: pAmt,
        paymentMode: p.payment_mode || p.paymentMode || "Cash",
        transactionId: p.transaction_id || "",
        chequeNo: p.cheque_no || "",
        notes: p.notes || "Client payment",
        isStandalone: true,
      });
    }
  });

  // Sort descending by date
  txns.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

  const totalReceived = txns.reduce((s, t) => s + t.amount, 0);
  const totalOutstanding = allBills.reduce((s, q) => s + getBillBalance(q, paymentHistory), 0);

  return {
    allBills,
    totalBilled,
    totalReceived,
    totalOutstanding,
    paymentTransactions: txns,
  };
}

export interface SaveBillPaymentParams {
  bill: any;
  amount: number;
  date: string;
  paymentMode: string;
  receivedByName: string;
  receivedById?: string | null;
  chequeNo?: string;
  transactionId?: string;
  notes?: string;
}

/**
 * Updates payment received for a bill and synchronizes across quotations, payment_history, and clients.
 */
export async function saveBillPayment({
  bill,
  amount,
  date,
  paymentMode,
  receivedByName,
  receivedById = null,
  chequeNo = "",
  transactionId = "",
  notes = "",
}: SaveBillPaymentParams) {
  const billTotal = Number(bill.grand_total || bill.total_amount || 0);
  const newPaid = Math.max(0, Number(amount));
  const newStatus =
    newPaid >= billTotal
      ? "Paid"
      : newPaid > 0
      ? "Partial"
      : bill.due_date && new Date(bill.due_date) < new Date()
      ? "Overdue"
      : "Sent";

  // 1. Update quotations table
  const { error: qErr } = await supabase
    .from("quotations")
    .update({
      amount_paid: newPaid,
      status: newStatus,
      received_by_id: receivedById,
      received_by_name: receivedByName.trim(),
      received_at: date ? new Date(date).toISOString() : new Date().toISOString(),
      payment_mode: paymentMode,
    })
    .eq("id", bill.id);

  if (qErr) throw new Error("Failed to update quotation: " + qErr.message);

  // 2. Synchronize payment_history if client_id is present
  if (bill.client_id) {
    const invNo = bill.quote_number || bill.quotation_number || "";
    const normInv = normKey(invNo);

    // Look for existing payment_history records for this invoice
    const { data: existingPayments } = await supabase
      .from("payment_history")
      .select("id, amount, date, invoice_no")
      .eq("client_id", bill.client_id);

    const matchingPayment = (existingPayments || []).find((ep: any) => {
      const epInv = normKey(ep.invoice_no);
      return epInv && normInv ? epInv === normInv : false;
    });

    if (newPaid > 0) {
      if (matchingPayment) {
        // Update existing record
        await supabase
          .from("payment_history")
          .update({
            amount: newPaid,
            date,
            status: "Paid",
            payment_mode: paymentMode,
            cheque_no: chequeNo || null,
            transaction_id: transactionId || null,
            notes: notes || `Payment against ${invNo}`,
            received_by_id: receivedById,
            received_by_name: receivedByName.trim(),
          })
          .eq("id", matchingPayment.id);
      } else {
        // Insert new record
        await supabase.from("payment_history").insert({
          client_id: bill.client_id,
          invoice_no: invNo,
          date,
          amount: newPaid,
          status: "Paid",
          payment_mode: paymentMode,
          cheque_no: chequeNo || null,
          transaction_id: transactionId || null,
          notes: notes || `Payment against ${invNo}`,
          received_by_id: receivedById,
          received_by_name: receivedByName.trim(),
        });
      }
    } else if (matchingPayment) {
      // Payment cleared to 0, delete the record from payment_history
      await supabase.from("payment_history").delete().eq("id", matchingPayment.id);
    }

    // 3. Run centralized sync for this client's bills & payment history
    await syncClientAndBillPayments(bill.client_id);
  }

  return {
    newPaid,
    newStatus,
  };
}

/**
 * Synchronizes client payments and bill statuses completely between
 * payment_history, quotations, and clients tables.
 * Can be called whenever a payment is added/edited/deleted, or on page load.
 */
export async function syncClientAndBillPayments(clientId: string) {
  if (!clientId) return null;
  try {
    // 1. Fetch payments for this client
    const { data: allPayments, error: pErr } = await supabase
      .from("payment_history")
      .select("*")
      .eq("client_id", clientId);
    if (pErr) console.warn("[syncClientAndBillPayments] fetch payments error:", pErr.message);

    // Deduplicate payments if duplicate entries exist (same date + amount + invoice)
    const uniquePayments: any[] = [];
    (allPayments || []).forEach((p: any) => {
      const normInv = normKey(p.invoice_no);
      const isDup = uniquePayments.some((u: any) => {
        const uInv = normKey(u.invoice_no);
        const matchInv = normInv && uInv ? normInv === uInv : true;
        const matchAmt = Math.abs(Number(u.amount) - Number(p.amount)) < 0.01;
        const matchDate = (u.date || "").slice(0, 10) === (p.date || "").slice(0, 10);
        return matchInv && matchAmt && matchDate;
      });
      if (!isDup) uniquePayments.push(p);
    });

    // 2. Fetch all bills for this client
    const { data: allQuotes, error: qErr } = await supabase
      .from("quotations")
      .select("id, quote_number, grand_total, total_amount, amount_paid, status, type, is_bill, created_at")
      .eq("client_id", clientId)
      .order("created_at", { ascending: true });
    if (qErr) console.warn("[syncClientAndBillPayments] fetch bills error:", qErr.message);

    const clientBills = (allQuotes || []).filter(
      (b: any) => isBill(b) && b.status !== "Cancelled" && b.status !== "Draft"
    );

    const totalBilled = clientBills.reduce(
      (s: number, b: any) => s + Number(b.grand_total || b.total_amount || 0),
      0
    );
    const totalPaid = uniquePayments.reduce(
      (s: number, p: any) => s + (Number(p.amount) || 0),
      0
    );

    // Attribute payments to bills
    const billPaidMap = new Map<string, number>();
    const usedPaymentIds = new Set<string>();

    // Step A: Explicit invoice matches
    clientBills.forEach((b: any) => {
      const bInv = normKey(b.quote_number);
      let bPaid = 0;
      uniquePayments.forEach((p: any) => {
        const pInv = normKey(p.invoice_no);
        if (bInv && pInv && bInv === pInv) {
          bPaid += Number(p.amount || 0);
          usedPaymentIds.add(p.id);
        }
      });
      billPaidMap.set(b.id, bPaid);
    });

    // Step B: If client has unassigned payments (e.g. general advance without invoice #),
    // apply them to the oldest unpaid bill(s)
    let unassigned = uniquePayments
      .filter((p: any) => !usedPaymentIds.has(p.id))
      .reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

    if (unassigned > 0) {
      for (const b of clientBills) {
        const bTotal = Number(b.grand_total || b.total_amount || 0);
        const currentPaid = billPaidMap.get(b.id) || 0;
        const needed = Math.max(0, bTotal - currentPaid);
        if (needed > 0) {
          const apply = Math.min(unassigned, needed);
          billPaidMap.set(b.id, currentPaid + apply);
          unassigned -= apply;
        }
      }
    }

    // Step C: Update quotations in Supabase if changed
    for (const b of clientBills) {
      const bTotal = Number(b.grand_total || b.total_amount || 0);
      const bPaid = billPaidMap.get(b.id) || 0;
      const bStatus = bTotal > 0 && bPaid >= bTotal - 0.01 ? "Paid" : bPaid > 0 ? "Partial" : "Overdue";

      if (Number(b.amount_paid || 0) !== bPaid || b.status !== bStatus) {
        await supabase
          .from("quotations")
          .update({ amount_paid: bPaid, status: bStatus })
          .eq("id", b.id);
      }
    }

    // Step D: Update client record in Supabase
    const outstanding = Math.max(0, totalBilled - totalPaid);
    const paymentStatus = outstanding <= 0 && totalBilled > 0 ? "Paid" : (totalPaid > 0 ? "Partial" : "Overdue");

    await supabase
      .from("clients")
      .update({
        total_billed: totalBilled,
        outstanding,
        payment_status: paymentStatus,
      })
      .eq("id", clientId);

    return {
      totalBilled,
      totalPaid,
      outstanding,
      paymentStatus,
      billPaidMap,
    };
  } catch (err: any) {
    console.error("[syncClientAndBillPayments] unexpected error:", err?.message || err);
    return null;
  }
}
