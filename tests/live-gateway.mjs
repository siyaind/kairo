// Explicit, low-volume check of the production API. No wallet, signing or order submission.
import assert from 'node:assert/strict'
const base = 'https://kairo-six-swart.vercel.app'
const sol = 'So11111111111111111111111111111111111111112'
const bonk = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

async function read(path) {
  const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(18000) })
  assert.equal(response.status, 200, path + ' failed with HTTP ' + response.status)
  return response
}
async function data(path) {
  const response = await read('/v1/' + path)
  const { data } = await response.json()
  assert.ok(data, 'Missing data for ' + path)
  return data
}

const status = await data('ready')
assert.equal(status.network, 'mainnet-beta')
assert.equal(status.mode, 'live')
console.log('Gateway', status.coinGecko, 'RPC', status.rpc, 'Jupiter', status.jupiter)

const identity = await read('/.well-known/assetlinks.json')
assert.equal(identity.headers.get('content-type'), 'application/json')
assert.ok((await identity.json()).some(item => item.target.package_name === 'app.kairo.seeker'))
console.log('Android association published')

const results = await data('discover?q=bonk&page=1')
assert.ok(results.items.some(item => item.mint === bonk))
const global = await data('search?q=bonk&page=1')
assert.ok(global.items.some(item => item.id === 'bonk'))
const market = await data('markets?page=1')
assert.ok(market.items.some(item => item.id === 'usd-coin' && +item.priceUsd > 0))
const pools = await data('radar/' + bonk)
assert.equal(pools.mint, bonk)
assert.ok(pools.pools.some(pool => +pool.reserve > 0))
console.log('Search, market references and Solana reserves available')

// Probe using the well-known wrapped SOL mint as an address, never a user's wallet.
const overview = await data('public-wallets/' + sol + '/overview')
assert.equal(overview.network, 'mainnet-beta')
assert.equal(overview.address, sol)
assert.ok(overview.coverage.native && overview.coverage.spl && overview.coverage.token2022)
console.log('Mainnet RPC returned all account types')

const quote = await data('exit/' + sol + '?amount=1000000000')
assert.equal(quote.mint, sol)
assert.equal(quote.amount, '1000000000')
assert.ok(BigInt(quote.outAmount) > 0n)
assert.ok(!('transaction' in quote))
assert.ok(Date.parse(quote.expiresAt) > Date.now())
console.log('Jupiter returned a current USDC estimate')
