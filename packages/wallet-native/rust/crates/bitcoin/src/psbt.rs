use std::str::FromStr;
use std::sync::Arc;

use bdk_wallet::bitcoin::consensus::encode::serialize_hex;
use bdk_wallet::bitcoin::psbt::{self, Psbt};
use bdk_wallet::bitcoin::{ScriptBuf, Witness};

use super::BitcoinError;

/// A partially signed Bitcoin transaction (BIP-174).
#[derive(uniffi::Object, Clone, Debug)]
pub struct BitcoinPsbt {
    pub(crate) inner: Psbt,
}

impl BitcoinPsbt {
    /// The output script an input spends, from its UTXO fields.
    pub(crate) fn spent_script(&self, index: usize) -> Option<&ScriptBuf> {
        let input = &self.inner.inputs[index];
        if let Some(output) = &input.witness_utxo {
            return Some(&output.script_pubkey);
        }
        let vout = self.inner.unsigned_tx.input[index].previous_output.vout;
        input
            .non_witness_utxo
            .as_ref()?
            .output
            .get(vout as usize)
            .map(|output| &output.script_pubkey)
    }

    fn is_final(input: &psbt::Input) -> bool {
        input.final_script_witness.is_some() || input.final_script_sig.is_some()
    }
}

#[uniffi::export]
impl BitcoinPsbt {
    /// Parses a base64 PSBT.
    #[uniffi::constructor]
    pub fn from_base64(base64: String) -> Result<Arc<Self>, BitcoinError> {
        let inner = Psbt::from_str(base64.trim())
            .map_err(|error| BitcoinError::invalid_psbt(error.to_string()))?;
        Ok(Arc::new(Self { inner }))
    }

    /// The PSBT in base64.
    pub fn to_base64(&self) -> String {
        self.inner.to_string()
    }

    /// The id of the transaction (signing does not change it: every input
    /// this library signs is segwit).
    pub fn txid(&self) -> String {
        self.inner.unsigned_tx.compute_txid().to_string()
    }

    /// The fee in sats. Fails when an input lacks its UTXO.
    pub fn fee(&self) -> Result<u64, BitcoinError> {
        Ok(self
            .inner
            .fee()
            .map_err(|error| BitcoinError::invalid_psbt(error.to_string()))?
            .to_sat())
    }

    /// The virtual size of the signed transaction: finalized inputs count as
    /// they are, unsigned P2WPKH inputs with a 72-byte signature (the largest
    /// the signer makes), other unsigned inputs without their witness.
    pub fn vsize(&self) -> u64 {
        let mut tx = self.inner.unsigned_tx.clone();
        for (index, (txin, input)) in tx.input.iter_mut().zip(&self.inner.inputs).enumerate() {
            if let Some(witness) = &input.final_script_witness {
                txin.witness = witness.clone();
            }
            if let Some(script_sig) = &input.final_script_sig {
                txin.script_sig = script_sig.clone();
            }
            if !Self::is_final(input)
                && self
                    .spent_script(index)
                    .is_some_and(|script| script.is_p2wpkh())
            {
                txin.witness = Witness::from_slice(&[[0u8; 72].as_slice(), [0u8; 33].as_slice()]);
            }
        }
        tx.vsize() as u64
    }

    /// The fee rate in sat/kvB (rounded up) at the size `vsize()` estimates.
    pub fn fee_rate_sat_per_kvb(&self) -> Result<u64, BitcoinError> {
        let fee = self.fee()?;
        Ok((fee * 1000).div_ceil(self.vsize().max(1)))
    }

    /// Whether every input is finalized, so `extract_tx_hex` succeeds.
    pub fn is_finalized(&self) -> bool {
        self.inner.inputs.iter().all(Self::is_final)
    }

    /// The signed transaction, consensus-encoded in hex.
    ///
    /// Fails unless every input is finalized, and when the fee rate is absurd
    /// (above 25,000 sat/vB).
    pub fn extract_tx_hex(&self) -> Result<String, BitcoinError> {
        if let Some(index) = self
            .inner
            .inputs
            .iter()
            .position(|input| !Self::is_final(input))
        {
            return Err(BitcoinError::invalid_psbt(format!(
                "input {index} is not finalized"
            )));
        }
        let tx = self
            .inner
            .clone()
            .extract_tx()
            .map_err(|error| BitcoinError::invalid_psbt(error.to_string()))?;
        Ok(serialize_hex(&tx))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_text_that_is_not_a_psbt() {
        assert!(matches!(
            BitcoinPsbt::from_base64("cHNidP8=".to_owned()),
            Err(BitcoinError::InvalidPsbt { .. })
        ));
        assert!(BitcoinPsbt::from_base64("not base64".to_owned()).is_err());
    }
}
