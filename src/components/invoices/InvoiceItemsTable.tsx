"use client";

import { BillItem } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";
import { formatQuantityValue } from "./invoiceHelpers";

interface InvoiceItemsTableProps {
  items: BillItem[];
  showTaxColumn?: boolean;
}

export default function InvoiceItemsTable({
  items,
  showTaxColumn = false,
}: InvoiceItemsTableProps) {
  const resolveBrand = (item: BillItem): string => {
    if (item.brand && item.brand.trim()) return item.brand.trim();
    if (item.item_category === "cement" && item.unit !== "SERVICE") {
      return item.item_name.replace(/\s*Cement$/i, "");
    }
    return "—";
  };

  const hasAnyBrand = items.some((it) => resolveBrand(it) !== "—");

  return (
    <section className="py-2">
      <div className="overflow-x-auto print:overflow-visible rounded-lg border border-slate-200 print:rounded-none print:border-x-0">
        <table className="w-full min-w-[560px] print:min-w-0 text-left text-xs border-collapse">
          <thead className="bg-slate-50 border-b border-slate-200 text-[#14263D] text-[10px] font-extrabold uppercase tracking-wider">
            <tr>
              <th className="py-2.5 px-3 w-10 text-center">#</th>
              <th className="py-2.5 px-3">Description</th>
              {hasAnyBrand && <th className="py-2.5 px-3 w-36">Brand</th>}
              <th className="py-2.5 px-3 w-24 text-right">Qty</th>
              <th className="py-2.5 px-2.5 w-16 text-left">Unit</th>
              <th className="py-2.5 px-3 w-24 text-right">Rate (₹)</th>
              {showTaxColumn && (
                <th className="py-2.5 px-3 w-24 text-right">Taxable (₹)</th>
              )}
              <th className="py-2.5 px-3 w-28 text-right">Amount (₹)</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 text-slate-800">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={5 + (hasAnyBrand ? 1 : 0) + (showTaxColumn ? 1 : 0)}
                  className="py-6 text-center text-slate-400 text-xs"
                >
                  No line items recorded on this invoice.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr
                  key={item.id || idx}
                  className="hover:bg-slate-50/60 transition-colors break-inside-avoid"
                >
                  <td className="py-2.5 px-3 text-center align-top font-mono text-[11px] text-slate-500 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 align-top font-medium text-slate-900 break-words leading-snug">
                    {item.item_name}
                  </td>
                  {hasAnyBrand && (
                    <td className="py-2.5 px-3 align-top text-slate-600 break-words leading-snug">
                      {resolveBrand(item)}
                    </td>
                  )}
                  <td className="py-2.5 px-3 align-top text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatQuantityValue(item.quantity)}
                  </td>
                  <td className="py-2.5 px-2.5 align-top text-left text-[11px] font-semibold uppercase text-slate-500 whitespace-nowrap">
                    {item.unit || "UNIT"}
                  </td>
                  <td className="py-2.5 px-3 align-top text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                    {formatCurrency(item.unit_price, false)}
                  </td>
                  {showTaxColumn && (
                    <td className="py-2.5 px-3 align-top text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(item.total_amount, false)}
                    </td>
                  )}
                  <td className="py-2.5 px-3 align-top text-right font-mono font-bold text-[#14263D] tabular-nums whitespace-nowrap">
                    {formatCurrency(item.total_amount, false)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
