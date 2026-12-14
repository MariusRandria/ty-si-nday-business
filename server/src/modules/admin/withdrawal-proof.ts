export type WithdrawalProofExtension = 'pdf' | 'png'

export function getWithdrawalProofExtension(buffer: Buffer, mimeType: string): WithdrawalProofExtension | null {
  if (mimeType === 'application/pdf' && buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf'
  if (mimeType === 'image/png'
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  return null
}
