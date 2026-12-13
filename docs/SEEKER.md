# KAIRO for Android

## First run

1. Install the matching APK from the README. Allow the Android installer to open this download. KAIRO uses the package `app.kairo.seeker`. The earlier preview can stay installed.
2. Open **Demo**. The app creates a private practice account on this phone with 10,000 virtual USDC. Demo balances survive restarts. Clearing app data removes them.
3. Choose **Seeker**. Pick a widget, tap Add, then confirm placement in the launcher. A long press on an empty launcher space also opens the widget picker.
4. Tap **Market Radar**, or share one public Solana token mint from another app as plain text. Check the full mint in the result. QR and share are for research. Never paste a secret key or recovery phrase.
5. Pick a size in **Exit Intelligence**. The public mint and exact size go to Jupiter. Check another size to see a new estimate. No wallet or funds are needed.
6. Choose **Practice SOL / USDC**. Enter a small virtual amount, review the simulated fee and output, then confirm. Open **Portfolio** and change the Stress Lab assumption. Open EVE and ask about your portfolio.

## Wallet walkthrough

Use the [Solana Mobile Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) on a test Android device or emulator. Open **Seeker → Connect wallet**. Review the authorization request in the wallet. KAIRO's signing tools default to Devnet. Tap **Review and sign message** and check the exact text in the wallet. Rejecting is safe. You can retry, disconnect and reconnect. The separate transaction check prepares a memo for signing only and requires a wallet with sufficient Devnet SOL for the fee check. No transaction is broadcast by KAIRO.

Wallet authorization and public balances have separate purposes. The **Live** screen uses mainnet read-only RPC for the authorized public address. The Genesis Token and .skr lookups also use mainnet. A missing response can leave partial coverage. Owning a Genesis Token does not prove the current device is a Seeker.

## Interpreting a quote

- The onchain reference is the CoinGecko or GeckoTerminal token price multiplied by the selected token quantity. Pool reserve is the provider's reported pool total. Pools are ranked by reported 24-hour volume within the fetched sample. A pool with the asset on the quote side omits base-side movement and trade direction.
- KAIRO asks [Jupiter](https://developers.jup.ag/docs/swap/order-and-execute) for USDC output without providing a taker. It discards transaction data. The estimate expires within 25 seconds. Without a matching route, no estimate is shown.
- The USD comparison multiplies quoted USDC by CoinGecko's USDC market price. Stale reference observations disable the comparison. Differences can reflect market timing, spread, liquidity, route selection and fees. Network costs are outside the preview.
- Demo trades use a separate reference-price simulation with a modeled 5 basis points of impact and 10 basis points of fees. The quote is valid for at most 30 seconds. Only virtual SOL and USDC are supported.
- Widgets display public information. Portfolio Pulse always masks amounts. Android schedules refreshes and can delay them. Price alerts are evaluated on foreground observations. They are not a continuous background monitoring service.

## Hosting

The preview uses the stateless gateway in `apps/gateway`. Stage a clean directory outside the repository with `node apps/gateway/stage.mjs ../kairo-seeker-api`. The script includes the shared Solana reader. Deploy that directory to Vercel with the Node runtime and the included routing configuration. The gateway has no database dependency. The separate server in `apps/api` uses PostgreSQL and Redis. Its setup is documented in [RENDER-DEPLOY.md](RENDER-DEPLOY.md).

Set `COINGECKO_PRO_API_KEY` in the gateway's Production environment to use authenticated CoinGecko endpoints. Set `SOLANA_RPC_URL` to a full HTTPS mainnet RPC URL. An optional `JUPITER_API_KEY` can be used for quotes. Redeploy after changing provider variables and check `/v1/ready`. This endpoint reports configuration only. Check actual markets, radar and wallet responses after switching providers. No provider secret belongs in the Android build, client variables, or logs.

Public endpoints can throttle requests. The gateway's burst limits are per instance. Before scaling, add a distributed budget and rate limiting. For a separate deployment update the public gateway origin in `apps/mobile-ui/api.ts` and `plugins/KairoNative.kt`. Set the same HTTPS wallet identity in `src/features/core/data-access/app-providers.tsx` and `src/features/wallet/util/create-sign-in-payload.tsx` before prebuild. Publish your own signing certificate fingerprint in `apps/gateway/lib/assetlinks.json`. The checked-in fingerprint applies only to the signed preview. A local debug build has a different signer.

After deployment, open the following public endpoints on the hosting domain.

- `/v1/ready` shows the selected provider modes. Expect `pro` and `configured` after adding both credentials.
- `/v1/markets` should include SOL and USDC with recent timestamps. If only spot prices are available, the gateway can return a shorter list.
- `/v1/radar/So11111111111111111111111111111111111111112` should show the wrapped SOL mint and its pools.
- `/v1/exit/So11111111111111111111111111111111111111112?amount=1000000000` requests an expiring estimate for 1 SOL.
- `/v1/public-wallets/<public-address>/overview` tests the mainnet endpoint. Use a test address and check coverage of native SOL, SPL and Token-2022. The on-device Genesis Token and .skr name checks use the public mainnet RPC independently.

## Privacy

The portable preview keeps Demo balances in Android secure storage and watchlist and alert settings in app storage. EVE's deterministic answers run on-device. Widget preferences store public market observations only. Sharing extracts a candidate mint without forwarding the original message. Public lookups send the relevant mint, wallet address or token size to the gateway and data providers. External links open only when tapped. Treat the preview as a test build and use a test wallet.
