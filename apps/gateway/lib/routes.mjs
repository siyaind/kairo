// Git-based deployments can import the shared reader directly. The isolated
// deployment script substitutes the implementation in its staging directory.
export {createSolanaReader,isAddress} from '../../../packages/solana-read/routes.mjs'
