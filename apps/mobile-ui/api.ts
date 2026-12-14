export type ThemeName = 'dark' | 'light'
export const SOL = 'So11111111111111111111111111111111111111112'
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export type Market = {
  image?:string; id: string; name: string; symbol: string; priceUsd: string | null; change24hPct: string | null
  volume24hUsd: string | null; marketCapUsd: string | null; asOf: string | null
}
export type Feed<T> = {
  items: T[]; source: string; sourceUrl: string; attribution: string; observedAt: string
  freshness: string; nextPage?: number | null
}
export type Candle = { time: string; open: string; high: string; low: string; close: string }
export type Balance = { mint: string; decimals: number; amountBaseUnits: string }
export const gateway='https://kairo-six-swart.vercel.app'
const origin=process.env.EXPO_PUBLIC_API_URL||gateway
export type Token={mint:string;symbol:string;name:string;price:string|null;change:string|null;volume:string|null;reserve:string|null;image?:string}
export type Tokens={items:Token[];observedAt:string;sourceUrl:string;nextPage:number|null}
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) { super(message) }
}

function validatedOrigin() {
  if (!origin) throw new Error('This build needs a Kairo API address.')
  const url = new URL(origin)
  const local = __DEV__ && ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('The Kairo API address is invalid.')
  }
  return url.origin
}

export async function api<T>(path: string, options: {signal?: AbortSignal} = {}): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  options.signal?.addEventListener('abort', abort)
  if (options.signal?.aborted) controller.abort()
  const timeout = setTimeout(abort, 20000)
  try {
    const url=validatedOrigin()+'/v1'+path
    let response = await fetch(url,{signal:controller.signal})
    // Older gateway deployments lack token discovery. Never forward wallet or order requests.
    if(origin===gateway&&/^\/(discover|search|watch|tokens)\?/.test(path)&&[400,404].includes(response.status)){
      response=await fetch('https://kairo-seeker-api.vercel.app/v1'+path,{signal:controller.signal})
    }
    const payload = await response.json().catch(() => null)
    if (!response.ok) {
      throw new ApiError(payload?.error?.message || 'The Kairo service could not complete the request.', response.status, payload?.error?.code || 'SERVICE_ERROR')
    }
    if (!payload || !('data' in payload)) throw new Error('The Kairo service returned an unreadable result.')
    return payload.data as T
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener('abort', abort)
  }
}

export function amountUnits(input: string, decimals: number): string | null {
  if (input.length > 64 || !/^\d+(\.\d+)?$/.test(input)) return null
  const [whole, fraction = ''] = input.split('.')
  if (fraction.length > decimals) return null
  const raw = (whole + fraction.padEnd(decimals, '0')).replace(/^0+(?=\d)/, '')
  return raw === '0' ? null : raw
}
export function units(raw: string, decimals: number): string {
  if (!/^\d+$/.test(raw) || !Number.isInteger(decimals) || decimals < 0 || decimals > 30) return 'Unavailable'
  if (decimals === 0) return raw
  const padded = raw.padStart(decimals + 1, '0')
  const frac = padded.slice(-decimals).replace(/0+$/, '')
  return padded.slice(0, -decimals) + (frac ? '.' + frac : '')
}
export function money(value: string | null | undefined, compact = false) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  const n = Number(value)
  if(compact){
    const scale = [1e12,1e9,1e6,1e3].find(factor=>Math.abs(n)>=factor)
    if(scale)return '$'+(n/scale).toFixed(2)+(scale===1e12?'T':scale===1e9?'B':scale===1e6?'M':'K')
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: compact ? 'compact' : 'standard', maximumFractionDigits: n > 0 && n < 0.01 ? 8 : 2 }).format(n)
}
export function percent(value: string | null | undefined) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—'
  return (Number(value) > 0 ? '+' : '') + Number(value).toFixed(2) + '%'
}
export function errorText(error: unknown) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.name === 'AbortError') return 'Request timed out. Pull down to retry.'
  if (error instanceof Error && /network|fetch/i.test(error.message)) return 'Kairo is offline. Check your connection and retry.'
  return error instanceof Error ? error.message : 'Unable to load this data.'
}
