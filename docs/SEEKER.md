# KAIRO on Android

## Install

Open the [signed Android release](https://github.com/siyaind/kairo/releases/tag/v0.3.0). Select ARM64 on a Seeker or another ARM64 Android phone and x86_64 on the emulator. Compare the APK SHA-256 with the listed digest before installing. Version 0.3.0 can update the signed 0.2.1 package `app.kairo.seeker`. A local build signed with a different certificate cannot update it.

This build uses mainnet. Previously saved practice balances are never treated as wallet assets. Disconnect and reconnect a wallet if you previously authorized the test network.

## Research

- **Home** shows SKR price, the selected pool’s 24-hour movement, reserves and volume, then Solana trends and your watchlist.
- **Markets → Solana** opens trending pools. Search by name or symbol using at least two characters, or paste a mint. Pools with the same mint are grouped within a page. The pool with the highest reported reserve supplies the row. Results can vary between pages as pools move in rank. A familiar symbol alone proves nothing about the mint.
- **Markets → Global** browses 100 coins per page. Search uses CoinGecko's catalog and hydrates up to 30 results at a time. Global listings can include non-Solana assets. Open a coin to inspect its chart and star it. Global watchlists use CoinGecko IDs.
- **Radar** accepts one Solana mint via paste, QR or Android text sharing. Confirm the full mint against a trusted source. Onchain coverage varies. Tokens without a pool, a fresh reference or an available Jupiter route can have incomplete results.
- **Seeker** includes Market Radar, SKR Tracker, EVE Insights, Portfolio Pulse and Quick Actions. The launcher controls placement and refresh timing. Portfolio Pulse masks balances.
- **Portfolio** reads native SOL and token accounts on mainnet. The app requests prices for the first 30 distinct mints, with SOL and USDC references where available. A count explains coverage. Missing prices are excluded from the displayed sum. Illiquid or unsolicited tokens may show an unreliable value. Stress Lab applies user-selected scenarios only to SOL and USDC.
- Price alerts run on foreground observations and can miss crossings between checks. Android may delay widget refresh. Check timestamps before using displayed data.

## Compare an exit

Enter an amount in token units. The gateway asks Jupiter for USDC output using the mint, raw quantity and USDC mint. It omits the taker and returns only selected quote fields. The three size requests are paced and can take several seconds. Market prices can move between requests. Estimates expire within 25 seconds. The app omits USD comparison if the USDC timestamp or the token observation is two minutes old. Observation time records when the gateway fetched the onchain data. Upstream data can lag.

The USDC amount is multiplied by CoinGecko’s current USDC/USD price. Market value is calculated independently from the selected token price. Their difference includes market timing and potentially routing, fees and spread. Network fees are outside the estimate. Routes can disappear.

**Buy and Sell leave KAIRO.** Review the two mints in the prompt. The link opens Jupiter’s mainnet swap form with those mints. Enter the amount again and review the new quote there. KAIRO cannot guarantee the receiving application will preserve the selection. Only proceed if the form and wallet show the intended assets and amounts.

## Connect and sign

Use a disposable test wallet for evaluation. Choose **Seeker → Connect wallet**. Check the HTTPS identity and mainnet network before authorizing. KAIRO displays a message about wallet access. Tap **Review and sign message** and inspect the request in your wallet. The result indicates whether the adapter returned a signed payload. The message grants no spending approval. No transaction is broadcast by KAIRO.

Genesis Token and .skr lookups run separately over mainnet. Ownership of a Genesis Token does not authenticate the physical device. The test wallet does not establish Seed Vault support.

## Hosting

The Git integration builds the repository root. `vercel.json` stages the public site using `apps/gateway/site.mjs` and forwards API routes to `api/kairo.mjs`. The gateway uses the shared Solana reader without requiring a database. For a standalone deployment, run `node apps/gateway/stage.mjs ../kairo-seeker-api` into an empty directory outside the checkout.

Configure Production and redeploy after changing secrets. Set `COINGECKO_PRO_API_KEY` for the Pro API, `SOLANA_RPC_URL` to a full HTTPS mainnet endpoint and `JUPITER_API_KEY` to the server key. Without these, the gateway can use public CoinGecko, GeckoTerminal, public Solana RPC and keyless Jupiter with lower request limits. Burst protection is per instance. Use distributed rate limiting and provider usage budgets before a wider launch.

Check the [readiness endpoint](https://kairo-six-swart.vercel.app/v1/ready). It reports configuration without validating credentials. Verify actual calls separately.

- [SOL and USDC in markets](https://kairo-six-swart.vercel.app/v1/markets?page=1)
- [Solana pool search](https://kairo-six-swart.vercel.app/v1/discover?q=bonk&page=1)
- [Wrapped SOL research](https://kairo-six-swart.vercel.app/v1/radar/So11111111111111111111111111111111111111112)
- [Expiring 1 SOL estimate](https://kairo-six-swart.vercel.app/v1/exit/So11111111111111111111111111111111111111112?amount=1000000000)
- `/v1/public-wallets/<public-address>/overview` for RPC coverage with a test address.

For a separate deployment change the gateway in `apps/mobile-ui/api.ts`, `plugins/KairoNative.kt` and the wallet identity in `src/features/core/data-access/app-providers.tsx` and `src/features/wallet/util/create-sign-in-payload.tsx`. Publish the corresponding signing fingerprint in `apps/gateway/lib/assetlinks.json`. Serve it at `/.well-known/assetlinks.json` with the exact media type `application/json`.

## Privacy

The app keeps preferences, watchlists, alert rules and wallet authorization state on the device. EVE responses are deterministic and computed on-device. Widget storage contains public market observations. Searches and market queries send the relevant text or public mints to the gateway. Shared messages are parsed for a mint before research. The portfolio sends a public wallet address to the gateway and RPC provider. Pricing requests can reveal a set of holdings. Jupiter receives the requested pair and size for estimates. Other sites have their own privacy practices. Do not paste credentials, private keys or recovery phrases into KAIRO.
