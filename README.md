# KAIRO

**What could you actually sell for?** Start from an Android widget, scan a Solana mint or share a token link. KAIRO shows pool activity, lets you compare a Jupiter estimate with the displayed market value, and explains the difference through EVE. Practice with virtual funds before you connect a wallet.

**[Download KAIRO for Android · ARM64](https://github.com/siyaind/kairo/releases/download/v0.2.1/KAIRO-0.2.1-arm64-v8a.apk)** · [x86_64 emulator](https://github.com/siyaind/kairo/releases/download/v0.2.1/KAIRO-0.2.1-x86_64.apk) · [Checksums](https://github.com/siyaind/kairo/releases/tag/v0.2.1)

Version 0.2.1 is a signed preview. Open **Demo → Seeker → Add Market Radar** and confirm placement. Tap the widget, enter 1 SOL and compare the 25% and 100% estimates. To try signing, install a [test wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases), then choose **Seeker → Connect wallet → Review and sign message**.

<p>
  <img src="docs/screenshots/widget.png" width="24%" alt="Market Radar on the Android launcher">
  <img src="docs/screenshots/radar.png" width="24%" alt="SOL pool activity and EVE’s explanation">
  <img src="docs/screenshots/exit.png" width="24%" alt="A USDC estimate compared with the SOL reference price">
  <img src="docs/screenshots/signing.png" width="24%" alt="Message signing result with a test wallet">
</p>

Captured on Android 15 with the Solana Mobile Fake Wallet. Displayed prices are historical. Physical Seeker and hardware signing checks remain open.

[Download page](https://kairo-seeker-api.vercel.app/) · [Android walkthrough](docs/SEEKER.md) · [Three-minute demo guide](docs/DEMO-GUIDE.md) · [Hosted API status](https://kairo-seeker-api.vercel.app/v1/ready)

## Long Tail · Seeker Mobile Apps

The Android baseline was scaffolded on December 9, 2026 using the [official Expo wallet template](docs/PROVENANCE.md). The December 13 Seeker build added five native launcher widgets, the Seeker Hub, Android sharing, QR research, mint-specific pool comparisons, expiring estimates, a portfolio stress calculator, local alerts and a portable practice account. The [track brief](https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data) covers the judging criteria.

### How CoinGecko API is used

[CoinGecko](https://www.coingecko.com/) market listings and OHLC observations drive watchlists, price charts, Demo quotes, alerts and portfolio scenarios. [GeckoTerminal](https://www.geckoterminal.com/) supplies Solana mint metadata, onchain prices, reserves, pool volume and hourly trade counts. Market Radar filters pools by mint and shows directional data only when it describes the selected token.

Jupiter supplies the size-specific USDC estimate. KAIRO compares that estimate against a token reference using a separate USDC/USD price. Missing routes, old references and expired quotes are handled separately. KAIRO never submits the order.

### How Solana Mobile is used

Open **Seeker → Connect wallet** with a Mobile Wallet Adapter wallet. Authorize the connection, review the message and sign it in the wallet. Devnet is the default signing network. The Live portfolio uses read-only Solana mainnet queries. Seeker Hub looks up the Genesis Token and .skr domain, and includes the [official SKR mint](https://docs.solanamobile.com/solana-mobile-stack/skr). Use a test wallet.

Launcher widgets show public observations or privacy-preserving shortcuts. Open a widget or share one Solana mint as plain text to start research. Demo starts with 10,000 virtual USDC held locally in the portable build. Real-fund trading and transaction broadcasts are disabled.

## Local development

Use Node 24, JDK 21 and an Android SDK. Expo Go cannot load the native wallet modules. Leave provider keys out of this checkout. The default preview connects to the hosted gateway, with device-local Demo and EVE.

```bash
npm ci
npx expo prebuild --platform android --no-install
npm run android
```

### Optional database-backed server

For the complete PostgreSQL and Redis ledger, use the Linux development scripts and install the service dependencies.

```bash
npm ci
npm ci --prefix packages/analytics
npm ci --prefix apps/api
npm ci --prefix packages/demo-engine
scripts/dev-services up
npm start --prefix apps/api
```

The API listens on `127.0.0.1:3100` locally. In another terminal, run `npx expo start --dev-client --port 19000`, then build and install with `npm run android`. To use this server in the Android emulator set `EXPO_PUBLIC_API_URL=http://10.0.2.2:3100` before starting Metro in development. For a physical device or distributable build, configure `EXPO_PUBLIC_API_URL` with an HTTPS API origin before bundling.

Set `COINGECKO_PRO_API_KEY` only in server or cloud secret settings. It is never an `EXPO_PUBLIC_` variable. `SOLANA_RPC_URL` is a server-side HTTPS mainnet RPC endpoint for read-only Live balances. The API reports missing provider configuration instead of inventing market or wallet data. See [.env.example](.env.example) for variable names and keep all values private.

See [gateway hosting](docs/SEEKER.md#hosting) for the portable build and [Render deployment](docs/RENDER-DEPLOY.md) for the database-backed server.

The alert worker is optional for local price notifications. Install its dependencies with `npm ci --prefix apps/worker`, then run `npm start --prefix apps/worker` while the API and data services are running.

## Checks

```bash
node --test tests/*.test.mjs packages/solana-read/test/*.test.mjs
npx tsc --noEmit
npm run lint:check
npm test --prefix packages/analytics
npm test --prefix packages/eve
npm test --prefix packages/wealth
npm run typecheck --prefix apps/api
npm test --prefix apps/api
npm test --prefix packages/demo-engine
npm test --prefix apps/worker
```

The server ledger and worker tests require PostgreSQL. [Data CI](.github/workflows/data-tests.yml) provisions a disposable instance. The portable practice tests run without a database. `scripts/dev-services check` verifies PostgreSQL and Redis after startup. Android wallet connect, sign, cancel, reconnect and Seeker checks require a compatible device or wallet emulator; source checks do not establish those results.

## Source and scope

- [Template provenance](docs/PROVENANCE.md)
- [Build package](docs/build-package/MASTER-BUILD-PROMPT.md)
- [Acceptance criteria](docs/build-package/testing/ACCEPTANCE-CRITERIA.md)
- [Wallet testing procedure](docs/WALLET-BASELINE.md)
- [Cloud workspace startup](docs/CLOUD-STARTUP.md)

Real fund execution requires separate provider validation, transaction checks, device proof and explicit approval. The wallet tools currently expose connection and signing checks without transaction broadcast.
