"use client";

import {
  Bill,
  BusinessBankAccount,
  BusinessProfile,
  Customer,
} from "@/lib/types";
import type { BillSettlementInfo } from "@/lib/storage";
import { computeInvoiceSummary } from "./invoiceHelpers";
import InvoiceHeader from "./InvoiceHeader";
import InvoiceCustomerDetails from "./InvoiceCustomerDetails";
import InvoiceItemsTable from "./InvoiceItemsTable";
import InvoiceTotals from "./InvoiceTotals";
import InvoiceAdditionalDetails from "./InvoiceAdditionalDetails";

interface InvoicePrintLayoutProps {
  bill: Bill;
  businessProfile: BusinessProfile;
  customer?: Customer | null;
  settlement?: BillSettlementInfo;
  bankAccount?: BusinessBankAccount | null;
}

export default function InvoicePrintLayout({
  bill,
  businessProfile,
  customer,
  settlement,
  bankAccount,
}: InvoicePrintLayoutProps) {
  const previewGoodsItems = (bill.items || []).filter(
    (it) =>
      it.unit !== "SERVICE" &&
      !(it.item_name || "").toLowerCase().includes("labour") &&
      !(it.item_name || "").toLowerCase().includes("staff & stock") &&
      !(it.item_name || "").toLowerCase().includes("transport")
  );
  const displayItems =
    previewGoodsItems.length > 0 ? previewGoodsItems : bill.items || [];
  const summary = computeInvoiceSummary(bill, settlement);

  return (
    <article
      id="printable-invoice-doc"
      className="bg-white text-slate-900 rounded-xl border border-[#E5EAF0] shadow-sm p-5 sm:p-8 max-w-[820px] w-full mx-auto space-y-3 print:max-w-none print:rounded-none print:border-0 print:shadow-none print:p-0"
    >
      <InvoiceHeader
        bill={bill}
        businessProfile={businessProfile}
        summary={summary}
      />

      <InvoiceCustomerDetails
        bill={bill}
        customer={customer}
        summary={summary}
      />

      <InvoiceItemsTable items={displayItems} showTaxColumn={summary.hasGst} />

      <InvoiceTotals summary={summary} />

      <InvoiceAdditionalDetails
        bill={bill}
        businessProfile={businessProfile}
        bankAccount={bankAccount}
        summary={summary}
      />
    </article>
  );
}
