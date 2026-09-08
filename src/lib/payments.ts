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
 * If status is "Paid", the paid amount is at least the bill's grand total.
 */
export function getBillPaidAmount(q: any): number {
  if (!q) return 0;
  const total = Number(q.grand_total || q.total_amount || 0);
  const paid = Number(q.amount_paid || 0);
  if (q.status === "Paid") {
    return paid > 0 ? paid : total;
  }
  return paid;
}

/**
 * Returns the remaining balance for a bill.
 */
export function getBillBalance(q: any): number {
  if (!q) return 0;
  if (q.status === "Paid") return 0;
  const total = Number(q.grand_total || q.total_amount || 0);
  const paid = getBillPaidAmount(q);
  return Math.max(0, total - paid);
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

    const paid = getBillPaidAmount(q);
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
  const totalOutstanding = allBills.reduce((s, q) => s + getBillBalance(q), 0);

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

    // 3. Recalculate client total_billed & outstanding
    const { data: allClientBills } = await supabase
      .from("quotations")
      .select("id, grand_total, total_amount, is_bill, type, quotation_number, quote_number, amount_paid, status")
      .eq("client_id", bill.client_id);

    const invoices = (allClientBills || []).filter(
      (b: any) => isBill(b) && b.status !== "Cancelled" && b.status !== "Draft"
    );

    const clientTotalBilled = invoices.reduce(
      (s: number, b: any) => s + (b.grand_total || b.total_amount || 0),
      0
    );

    const clientTotalPaid = invoices.reduce((s: number, b: any) => {
      if (b.id === bill.id) return s + newPaid;
      return s + getBillPaidAmount(b);
    }, 0);

    const clientOutstanding = Math.max(0, clientTotalBilled - clientTotalPaid);
    const clientPaymentStatus =
      clientOutstanding <= 0 ? "Paid" : clientTotalPaid > 0 ? "Partial" : "Overdue";

    await supabase
      .from("clients")
      .update({
        total_billed: clientTotalBilled,
        outstanding: clientOutstanding,
        payment_status: clientPaymentStatus,
      })
      .eq("id", bill.client_id);
  }

  return {
    newPaid,
    newStatus,
  };
}
