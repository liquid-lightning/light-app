// Adapted from Simplex's smplx-wasm crate (MIT).
use smplx_sdk::provider::SimplicityNetwork;

use super::SmplxError;

/// Resolves a network name to the Simplex SDK's network enum.
pub(crate) fn network_from_str(network: &str) -> Result<SimplicityNetwork, SmplxError> {
    match network {
        "liquid" => Ok(SimplicityNetwork::Liquid),
        "liquid-testnet" | "liquidtestnet" => Ok(SimplicityNetwork::LiquidTestnet),
        "elements-regtest" | "elementsregtest" | "regtest" => Ok(SimplicityNetwork::default_regtest()),
        other => Err(SmplxError::new(format!("Unknown network: {other}"))),
    }
}
