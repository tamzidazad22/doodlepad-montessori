/**
 * Print rules for the Staff Hours report. The report is printed from a dedicated
 * print-only block portaled straight under <body>, never from the dialog itself.
 * (Printing the dialog clipped the page: Radix positions it fixed, centers it with
 * a transform and caps its height with overflow, and all of that leaks into print.)
 */
export const STAFF_HOURS_PRINT_ROOT_ID = 'staff-hours-print-root'

export const STAFF_HOURS_PRINT_CSS = `
#${STAFF_HOURS_PRINT_ROOT_ID} { display: none; }
@media print {
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body { padding: 0 !important; margin: 0 !important; }
  body > *:not(#${STAFF_HOURS_PRINT_ROOT_ID}) { display: none !important; }
  #${STAFF_HOURS_PRINT_ROOT_ID} {
    display: block !important; position: static !important; transform: none !important;
    overflow: visible !important; max-height: none !important; width: 100% !important;
    margin: 0 !important; padding: 0 !important; color: #0f172a; font-family: inherit;
  }
  #${STAFF_HOURS_PRINT_ROOT_ID} table { width: 100%; border-collapse: collapse; }
  #${STAFF_HOURS_PRINT_ROOT_ID} tr { break-inside: avoid; }
  @page { margin: 0.6in; }
}
`
