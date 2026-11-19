export const CHECK_PHOTO_BUCKET = 'invoice-check-photos'
export const CHECK_PHOTO_MAX_BYTES = 4 * 1024 * 1024
export const CHECK_PHOTO_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const

export async function validatedCheckPhoto(file: File) {
  if (!file.size || file.size > CHECK_PHOTO_MAX_BYTES) return null
  const bytes = new Uint8Array(await file.arrayBuffer())
  const signatures = {
    'image/jpeg': { bytes: [0xff, 0xd8, 0xff], extension: 'jpg' },
    'image/png': { bytes: [137, 80, 78, 71, 13, 10, 26, 10], extension: 'png' },
    'application/pdf': { bytes: [37, 80, 68, 70, 45], extension: 'pdf' },
  }
  const signature = signatures[file.type as keyof typeof signatures]
  if (!signature || !signature.bytes.every((byte, index) => bytes[index] === byte)) return null
  return { file, extension: signature.extension }
}

export function offlineReceiptUrl(receiptId: string) {
  return `/parents/billing/receipt/${encodeURIComponent(receiptId)}`
}

export function paymentMethodLabel(method?: string | null) {
  switch (method) {
    case 'offline_check':
    case 'offline_cheque':
      return 'Check'
    case 'offline_cash':
      return 'Cash'
    case 'offline_bank_transfer':
      return 'Bank transfer'
    case 'offline_other':
      return 'Other offline payment'
    case 'stripe':
      return 'Online card / Apple Pay'
    case 'family_credit':
      return 'Family credit'
    default:
      return 'Electronic payment'
  }
}

export type OperatorOfflinePayment = {
  id: string
  invoice_id: string
  amount: number
  method: string
  paid_at: string
  check_number: string | null
  has_check_photo: boolean
}

export const operatorOfflinePaymentSelect = 'id,invoice_id,amount,method,paid_at,check_number,check_photo_path'

export function operatorOfflinePayment(
  row: Omit<OperatorOfflinePayment, 'has_check_photo'> & { check_photo_path: string | null },
): OperatorOfflinePayment {
  const { check_photo_path, ...payment } = row
  return { ...payment, has_check_photo: Boolean(check_photo_path) }
}
