# KAIRO development history

These notes record earlier builds. See the [current Android preview](../README.md) for the latest scope and verification.

## 13 December 2026 · Seeker preview 0.2.1

The [signed ARM64 and x86_64 packages](https://github.com/siyaind/kairo/releases/tag/v0.2.1) came from the same [Android build](https://github.com/siyaind/kairo/actions/runs/49142177869). Both passed APK v2 and v3 verification, had identical JavaScript bundles, and matched the SHA-256 digests in the release. Only x86_64 was installed here.

On Android 15 with the official Fake Wallet, the signed build displayed a verified identity, authorized a test account, returned a Devnet message signature and disconnected. The authorization cancellation path also returned to the app after Android Back. The launcher pinned a Market Radar widget and tapping it opened SOL research. A 1 SOL estimate displayed a comparison and then expired.

The previous 0.2.0 emulator run also covered a shared SKR link, two exit sizes, a virtual SOL purchase, persistence across a restart and portfolio stress scenarios. The portable gateway ran with public providers. Premium credentials, physical QR scanning, a Seeker, Seed Vault, positive Genesis Token ownership and transaction signing remain unverified. No funds were sent.

## 11 December 2026 · Phone preview and API deployment preparation

The [ARM64 preview APK](../downloads/KAIRO-phone-preview-arm64.apk) includes bundled JavaScript and an APK v2 signature. Its SHA-256 is `d8e12525023a85f44ce152f3595450b90084de3c967b00c8182c16465a2fe25a`. The owner reported successful installation and visible UI on an Android phone. Wallet authorization and individual feature flows have not yet been verified on that device. The APK uses a development signing key and has no `EXPO_PUBLIC_API_URL`, so server-backed features cannot load on the phone.

For API deployment, `Dockerfile.api` and `render.yaml` package the existing backend for Render. The container built locally. With local PostgreSQL 17 and Redis 7.4, `/v1/ready` returned HTTP 200, CoinGecko returned fresh SOL and USDC markets, and a Demo guest completed a simulated quote and fill. The 7 API tests, 10 Demo ledger tests, and API typecheck also passed. [Render setup](RENDER-DEPLOY.md) is prepared, but no Render service, database, or cache has been provisioned or verified. Render account access and private service URLs are needed before the phone can use the API. `SOLANA_RPC_URL` is still absent, blocking read-only Live balances.

The native Android home widget is not in this APK. Widget implementation was paused at the owner's request to prioritize the API.

## 10 December 2026 · Integration in progress

| Acceptance | State | Local evidence |
| --- | --- | --- |
| A01 · Official scaffold | Generated | See [provenance](PROVENANCE.md) for the CLI version and upstream template revision. |
| A01 · Dependency installation | Passed | npm installed 1,040 packages. The lockfile pins the resolved versions. |
| A01 · Static checks | Passed | `npx tsc --noEmit` and `npm run lint:check` exited successfully. |
| A01 · Prebuild and bundle | Passed | Expo generated the Android project and Metro exported the Android Hermes bundle. |
| A01 · Native baseline build | Passed locally | The official baseline built before feature integration. The local build log was `/tmp/kairo-build-dec10.log`. |
| A02 · Native installation and launch | Partial | The earlier x86_64 debug APK installed with `adb install --no-streaming -r` returning `Success` on the API 35 emulator. It reached Expo's development client and accepted a Metro bundle, but the last captured frame showed bundle loading at 87%, not the KAIRO Home screen. The emulator has no KVM and its `system_server` watchdog restarted after installation. The current branded APK builds and has an APK v2 signature but has not yet been installed. |
| A03 · Wallet interaction | Pending | Requires actual authorization, rejection, reconnection, message signing and transaction signing. The inherited Memo broadcast action has been removed from the app pending separate real-fund approval. |
| A04 · Seeker hardware | Pending | Requires a physical Seeker to verify device-specific capabilities. |
| A05 · KAIRO shell | Source integrated, device pending | Five tabs and Demo/Live switching are in `src/app/index.tsx`; `npx tsc --noEmit` and `npx expo export --platform android` passed. A fresh native build generated the supplied ribbon K splash and adaptive icon on `#0D0D18`, but device layout remains unverified. |
| A06, A32 · Demo ledger | Partial | 10 PostgreSQL integration tests passed. API `/v1/demo/guest` seeded 10,000 virtual USDC. On 10 December, an isolated guest completed a simulated 1 USDC→SOL quote and fill using fresh CoinGecko reference prices; the account ended with 9,999 virtual USDC and 16,725,593 SOL base units. Portfolio now exposes a confirmed Demo reset action. Full device flow and other asset classes remain pending. |
| A08, A10 · CoinGecko API | Partial | On 10 December, the cloud secret binding was ready and the real API returned HTTP 200 for `/v1/markets?ids=solana,usd-coin` with fresh CoinGecko observations, and HTTP 200 for `/v1/markets/solana/candles?days=7` with 42 bars. The general market page returned 30 assets with stale coverage because at least one source observation exceeded the freshness threshold. Seven API fixture tests passed for authentication errors, rate limits, malformed payloads, request budget, deduplication and stale fallback. Pools, provider wallet coverage and actual plan limits remain pending. No credential value was recorded. |
| A13, A33 · Analytics | Partial | 13 indicator, backtest and performance tests passed. API and mobile integration still need end-to-end evidence. |
| A14, A22 · Wealth | Partial | Five valuation, receipt, exit and scenario tests passed. Provider-linked opportunities and device flow remain pending. |
| A25, A26 · EVE | Partial | Nine deterministic answer and draft tests passed; EVE mobile screen bundles. Native interaction and voice are pending. |
| A27 · Price alerts | Partial | Storage and worker tests passed. Real delivery and deep links are pending. |
| A07, A09, A11–A12, A15–A24, A28–A31, A34–A40 | Pending | See the [acceptance criteria](build-package/testing/ACCEPTANCE-CRITERIA.md). |

The current checkout has an integrated but device-unverified native UI. The branded x86_64 development APK at `android/app/build/outputs/apk/debug/app-debug.apk` was built with `./gradlew --offline --init-script /tmp/kairo-from-source.gradle :app:assembleDebug -PreactNativeArchitectures=x86_64`. Its SHA-256 is `6abf34fdcf6a4d2bb8571f416e324001f25f8caf533f9e5443fa88231eac96a3`; its size is 109,992,919 bytes. Local build log: `/tmp/kairo-build-branded.log`. The source build override is needed only because this cloud proxy blocks React Native's prebuilt Maven artifact. Release signing, public deployment and real-fund operations remain separate release steps. No Live execution is enabled.

### Local infrastructure

`scripts/dev-services up` starts PostgreSQL 17 and Redis 7.4 in Docker with persistent volumes, loopback ports and local credentials. Authenticated SQL insertion and retrieval at six decimal places and an authenticated Redis ping passed, including after repeating startup. See the [local services guide](../infra/dev/README.md).

The local Solana validator returned healthy and reported version 1.18.26. See the [wallet acceptance procedure](WALLET-BASELINE.md) for test funding, native signing and evidence collection.
