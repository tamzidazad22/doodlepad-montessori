'use client'

import React from 'react'
import {
  Printer,
  Download,
  Building2,
  Calendar,
  User,
  FileText,
  CheckCircle2,
  DollarSign,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { PayStub } from '@/lib/paystubs'
import { formatCurrency, formatHours } from '@/lib/paystubs'

interface PayStubModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  payStub: PayStub | null
}

export function PayStubModal({ open, onOpenChange, payStub }: PayStubModalProps) {
  if (!payStub) return null

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto bg-white rounded-xl shadow-2xl p-0 border border-slate-200 focus:outline-none">
        {/* Print Stylesheet injection to ensure clean single-page US Letter / A4 printing */}
        <style dangerouslySetInnerHTML={{ __html: `
          @media print {
            body * {
              visibility: hidden !important;
            }
            #printable-pay-stub, #printable-pay-stub * {
              visibility: visible !important;
            }
            #printable-pay-stub {
              position: fixed !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              height: auto !important;
              margin: 0 !important;
              padding: 24px !important;
              background: white !important;
              color: #0f172a !important;
              z-index: 999999 !important;
              box-shadow: none !important;
              border: none !important;
            }
            .print-hide {
              display: none !important;
            }
            @page {
              size: letter;
              margin: 0.4in;
            }
          }
        `}} />

        {/* Modal Top Bar (Hidden in Print) */}
        <div className="print-hide sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-50/90 backdrop-blur-xs px-6 py-4 rounded-t-xl">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-slate-900">
                Staff Itemized Pay Stub
              </DialogTitle>
              <p className="text-xs text-slate-500">
                {payStub.employeeName} • {payStub.payPeriodStart} to {payStub.payPeriodEnd}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={handlePrint}
              className="gap-2 bg-slate-900 text-white hover:bg-slate-800 shadow-xs text-xs font-semibold px-3"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs text-slate-600 border-slate-200 hover:bg-slate-100"
              aria-label="Close dialog"
            >
              Close
            </Button>
          </div>
        </div>

        {/* Printable Pay Stub Document */}
        <div id="printable-pay-stub" className="p-6 md:p-8 space-y-6 text-slate-900 bg-white">
          {/* 1. Header: School Brand & Document Title */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-slate-900">
                  {payStub.schoolName}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                {payStub.schoolAddress}
              </p>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Employer Payroll System • Direct Deposit Statement
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="inline-block px-3 py-1 rounded-md bg-slate-100 text-slate-900 font-bold text-xs uppercase tracking-wider">
                Earnings Statement / Pay Stub
              </div>
              <div className="text-xs font-mono text-slate-500 mt-1.5">
                Ref: {payStub.statementNumber}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Issued: {payStub.paymentDate}
              </div>
            </div>
          </div>

          {/* 2. Employee & Pay Period Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">
                Employee
              </span>
              <div className="font-bold text-slate-900 text-sm">{payStub.employeeName}</div>
              <div className="text-slate-600 capitalize">{payStub.employeeRole}</div>
              {payStub.employeeEmail && (
                <div className="text-slate-400 text-[11px] truncate">{payStub.employeeEmail}</div>
              )}
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">
                Identification
              </span>
              <div className="font-medium text-slate-900">
                ID: <span className="font-mono">{payStub.employeeId}</span>
              </div>
              {payStub.adpAssociateOid ? (
                <div className="text-slate-600 font-mono text-[11px] mt-0.5">
                  ADP AOID: {payStub.adpAssociateOid}
                </div>
              ) : (
                <div className="text-slate-400 text-[11px] mt-0.5">Internal Payroll Record</div>
              )}
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">
                Pay Period
              </span>
              <div className="font-semibold text-slate-900">
                {payStub.payPeriodStart} to {payStub.payPeriodEnd}
              </div>
              <div className="text-slate-500 text-[11px] capitalize">
                {payStub.payFrequency} cycle
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-0.5">
                Payment Info
              </span>
              <div className="font-semibold text-slate-900">
                Pay Date: {payStub.paymentDate}
              </div>
              <div className="text-emerald-700 font-medium text-[11px]">
                Direct Deposit (ACH)
              </div>
            </div>
          </div>

          {/* 3. Itemized Earnings Breakdown */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Earnings Breakdown
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                Total Hours: {formatHours(payStub.totalHours)}
              </span>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Category / Description</th>
                    <th className="px-4 py-2.5 text-center">Hours</th>
                    <th className="px-4 py-2.5 text-right">Hourly Rate</th>
                    <th className="px-4 py-2.5 text-right">Gross Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {payStub.earnings.map((earn, idx) => (
                    <tr key={`${earn.code}-${idx}`} className="hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            {earn.code}
                          </span>
                          <span>{earn.description}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center text-slate-700 font-medium">
                        {earn.hours > 0 ? earn.hours.toFixed(1) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600 font-mono">
                        {earn.rate > 0 ? `$${earn.rate.toFixed(2)}` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-slate-900 font-mono">
                        {formatCurrency(earn.amount)}
                      </td>
                    </tr>
                  ))}
                  {/* Total Gross Row */}
                  <tr className="bg-slate-50/70 font-semibold border-t border-slate-200">
                    <td colSpan={3} className="px-4 py-2.5 text-slate-700 text-right">
                      Total Gross Earnings
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900 font-mono text-sm">
                      {formatCurrency(payStub.grossPay)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Statutory Withholdings & Deductions */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Statutory Withholdings & Deductions
              </h3>
              <span className="text-xs text-slate-500 font-medium">
                Standard Statutory Estimator
              </span>
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Deduction Description</th>
                    <th className="px-4 py-2.5 text-center">Tax Code</th>
                    <th className="px-4 py-2.5 text-right">Effective Rate</th>
                    <th className="px-4 py-2.5 text-right">Current Withholding</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {payStub.deductions.map((ded, idx) => (
                    <tr key={`${ded.code}-${idx}`} className="hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {ded.description}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono text-slate-500 text-[11px]">
                        {ded.code}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600 font-mono">
                        {(ded.rate * 100).toFixed(2)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-rose-700 font-mono">
                        -{formatCurrency(ded.amount)}
                      </td>
                    </tr>
                  ))}
                  {/* Total Deductions Row */}
                  <tr className="bg-slate-50/70 font-semibold border-t border-slate-200">
                    <td colSpan={3} className="px-4 py-2.5 text-slate-700 text-right">
                      Total Withholdings & Deductions
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-rose-700 font-mono text-sm">
                      -{formatCurrency(payStub.totalDeductions)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. Summary Box: Gross Pay, Deductions, Net Pay */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50">
            <div className="p-3 bg-white rounded-lg border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Total Gross Pay
              </span>
              <div className="text-xl font-bold text-slate-900 mt-1 font-mono">
                {formatCurrency(payStub.grossPay)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {formatHours(payStub.totalHours)} worked
              </div>
            </div>

            <div className="p-3 bg-white rounded-lg border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                Total Deductions
              </span>
              <div className="text-xl font-bold text-rose-700 mt-1 font-mono">
                -{formatCurrency(payStub.totalDeductions)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                FICA & statutory withholding
              </div>
            </div>

            <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
              <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider block">
                Net Pay Distribution
              </span>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono">
                {formatCurrency(payStub.netPay)}
              </div>
              <div className="text-[11px] text-emerald-800 font-medium mt-0.5">
                Direct Deposit Remittance
              </div>
            </div>
          </div>

          {/* 6. Employer Verification & Regulatory Notice */}
          <div className="pt-3 border-t border-slate-200 text-xs text-slate-500 space-y-1.5">
            <div className="flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="font-medium text-slate-700">
                {payStub.verificationStatement}
              </p>
            </div>
            <p className="text-[11px] text-slate-400 pl-6">
              This earnings statement is provided for your records. Please retain for federal and state tax preparation purposes. Questions regarding timesheets or rate calculations should be directed to the school operations director.
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
