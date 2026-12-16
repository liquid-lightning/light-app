use std::str::FromStr;

use bdk_wallet::KeychainKind;
use bdk_wallet::bitcoin::address::NetworkUnchecked;
use bdk_wallet::bitcoin::{Address, AddressType, FeeRate, Network, NetworkKind};

use super::BitcoinError;

/// A Bitcoin network.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum BitcoinNetwork {
    Mainnet,
    Testnet,
    Testnet4,
    Signet,
    Regtest,
}

impl BitcoinNetwork {
    pub(crate) fn bdk(self) -> Network {
        match self {
            Self::Mainnet => Network::Bitcoin,
            Self::Testnet => Network::Testnet,
            Self::Testnet4 => Network::Testnet4,
            Self::Signet => Network::Signet,
            Self::Regtest => Network::Regtest,
        }
    }

    pub(crate) fn kind(self) -> NetworkKind {
        self.bdk().into()
    }

    /// The BIP-44 coin type: 0 on mainnet, 1 on every test network.
    pub(crate) fn coin_type(self) -> u32 {
        match self {
            Self::Mainnet => 0,
            _ => 1,
        }
    }
}

/// A BIP-84 account's keychain: receive (`/0/*`) or change (`/1/*`).
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum BitcoinKeychain {
    External,
    Internal,
}

impl From<BitcoinKeychain> for KeychainKind {
    fn from(keychain: BitcoinKeychain) -> Self {
        match keychain {
            BitcoinKeychain::External => KeychainKind::External,
            BitcoinKeychain::Internal => KeychainKind::Internal,
        }
    }
}

impl From<KeychainKind> for BitcoinKeychain {
    fn from(keychain: KeychainKind) -> Self {
        match keychain {
            KeychainKind::External => BitcoinKeychain::External,
            KeychainKind::Internal => BitcoinKeychain::Internal,
        }
    }
}

/// The output script type of an address.
#[derive(uniffi::Enum, Clone, Copy, Debug, PartialEq, Eq)]
pub enum BitcoinScriptType {
    P2pkh,
    P2sh,
    P2wpkh,
    P2wsh,
    P2tr,
    /// A standard address of another type (pay-to-anchor, future witness
    /// versions).
    Other,
}

/// A parsed address.
#[derive(uniffi::Record, Clone, Debug, PartialEq, Eq)]
pub struct BitcoinParsedAddress {
    /// The address in its canonical form (lowercase for bech32).
    pub address: String,
    pub script_type: BitcoinScriptType,
    /// The output script paying the address.
    pub script_pubkey: Vec<u8>,
}

/// Parses `text` (surrounding whitespace ignored) as an address of `network`.
///
/// Fails with `InvalidAddress` when it is not an address and `WrongNetwork`
/// when it is one of another network. BIP-21 URIs are not accepted.
#[uniffi::export]
pub fn bitcoin_parse_address(
    text: String,
    network: BitcoinNetwork,
) -> Result<BitcoinParsedAddress, BitcoinError> {
    let address = parse_address(&text, network)?;
    let script_type = match address.address_type() {
        Some(AddressType::P2pkh) => BitcoinScriptType::P2pkh,
        Some(AddressType::P2sh) => BitcoinScriptType::P2sh,
        Some(AddressType::P2wpkh) => BitcoinScriptType::P2wpkh,
        Some(AddressType::P2wsh) => BitcoinScriptType::P2wsh,
        Some(AddressType::P2tr) => BitcoinScriptType::P2tr,
        _ => BitcoinScriptType::Other,
    };
    Ok(BitcoinParsedAddress {
        address: address.to_string(),
        script_type,
        script_pubkey: address.script_pubkey().into_bytes(),
    })
}

/// Parses an address of any network.
pub(crate) fn parse_unchecked(text: &str) -> Result<Address<NetworkUnchecked>, BitcoinError> {
    Address::from_str(text.trim()).map_err(|error| BitcoinError::InvalidAddress {
        msg: error.to_string(),
    })
}

/// Parses an address of `network`.
pub(crate) fn parse_address(text: &str, network: BitcoinNetwork) -> Result<Address, BitcoinError> {
    let address = parse_unchecked(text)?;
    if !address.is_valid_for_network(network.bdk()) {
        return Err(BitcoinError::WrongNetwork {
            address: text.trim().to_owned(),
            expected: network,
        });
    }
    Ok(address.assume_checked())
}

/// The highest fee rate accepted, 1,000 sat/vB: anything above is a typo.
const MAX_SAT_PER_KVB: u64 = 1_000_000;

/// The app's sat/kvB as a BDK fee rate (sat/kwu, a quarter of sat/kvB).
///
/// Rejects rates that round to 0 sat/kwu and rates above 1,000,000 sat/kvB.
pub(crate) fn fee_rate(sat_per_kvb: u64) -> Result<FeeRate, BitcoinError> {
    let sat_per_kwu = sat_per_kvb / 4;
    if sat_per_kwu == 0 || sat_per_kvb > MAX_SAT_PER_KVB {
        return Err(BitcoinError::InvalidFeeRate { sat_per_kvb });
    }
    Ok(FeeRate::from_sat_per_kwu(sat_per_kwu))
}

/// A BDK fee rate in sat/kvB.
pub(crate) fn fee_rate_sat_per_kvb(rate: FeeRate) -> u64 {
    rate.to_sat_per_kwu().saturating_mul(4)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_checks_the_network() {
        let parsed = bitcoin_parse_address(
            " BC1QCR8TE4KR609GCAWUTMRZA0J4XV80JY8Z306FYU ".to_string(),
            BitcoinNetwork::Mainnet,
        )
        .unwrap();
        assert_eq!(parsed.address, "bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu");
        assert_eq!(parsed.script_type, BitcoinScriptType::P2wpkh);
        assert_eq!(parsed.script_pubkey.len(), 22);

        assert!(matches!(
            bitcoin_parse_address(parsed.address.clone(), BitcoinNetwork::Signet),
            Err(BitcoinError::WrongNetwork {
                expected: BitcoinNetwork::Signet,
                ..
            })
        ));
        assert!(matches!(
            bitcoin_parse_address("bc1qnotanaddress".to_string(), BitcoinNetwork::Mainnet),
            Err(BitcoinError::InvalidAddress { .. })
        ));
        // Test networks share the `tb` prefix; regtest has its own.
        let signet = "tb1q6rz28mcfaxtmd6v789l9rrlrusdprr9pqcpvkl";
        for network in [
            BitcoinNetwork::Testnet,
            BitcoinNetwork::Testnet4,
            BitcoinNetwork::Signet,
        ] {
            bitcoin_parse_address(signet.to_string(), network).unwrap();
        }
        assert!(bitcoin_parse_address(signet.to_string(), BitcoinNetwork::Regtest).is_err());
        assert_eq!(
            bitcoin_parse_address(
                "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2".to_string(),
                BitcoinNetwork::Mainnet
            )
            .unwrap()
            .script_type,
            BitcoinScriptType::P2pkh
        );
    }

    #[test]
    fn fee_rates_in_sat_per_kvb() {
        assert_eq!(fee_rate(1_000).unwrap().to_sat_per_kwu(), 250);
        assert_eq!(fee_rate_sat_per_kvb(fee_rate(2_500).unwrap()), 2_500);
        assert!(fee_rate(0).is_err());
        assert!(fee_rate(3).is_err());
        assert!(fee_rate(1_000_000).is_ok());
        assert!(fee_rate(1_000_001).is_err());
    }
}
