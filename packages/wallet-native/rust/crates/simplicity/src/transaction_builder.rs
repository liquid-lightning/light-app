// Adapted from Simplex's smplx-wasm crate (MIT).
use std::collections::HashMap;
use std::str::FromStr;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use elements_miniscript::bitcoin::PublicKey;
use elements_miniscript::bitcoin::bip32::DerivationPath;
use simplicityhl::elements::confidential::{AssetBlindingFactor, ValueBlindingFactor};
use simplicityhl::elements::{
    self, AssetEntropy, AssetId, ContractHash, LockTime, OutPoint, Script, Sequence, TxOut, TxOutSecrets, Txid,
};
use simplicityhl::types::StructuralType;
use simplicityhl::value::StructuralValue;
use simplicityhl::{ResolvedType, TemplateProgramWitness, Value, WitnessNameToValueMap, WitnessValues};
use smplx_sdk::signer::Signer as SdkSigner;
use smplx_sdk::transaction::partial_input::IssuanceInput;
use smplx_sdk::transaction::{
    ChangeOutput, FinalTransaction, NativeSignature, PartialInput, PartialOutput, ProgramInput, ProgramSignature, UTXO,
};

use super::SmplxError;
use super::issuance_details::SmplxIssuanceDetails;
use super::program::sdk_program;
use wallet_native_runtime as runtime;

/// A transaction under construction.
///
/// Inputs are expected as an outpoint plus the raw `TxOut` they spend.
/// Coin selection and unblinding are the caller's responsibility.
#[derive(uniffi::Object)]
pub struct SmplxTransactionBuilder {
    transaction: Arc<Mutex<FinalTransaction>>,
}

#[uniffi::export]
impl SmplxTransactionBuilder {
    /// Starts an empty transaction.
    #[uniffi::constructor]
    #[must_use]
    pub fn new() -> Self {
        Self {
            transaction: Arc::new(Mutex::new(FinalTransaction::new())),
        }
    }

    /// Sets the block height this transaction may not be mined before.
    /// Unless a sequence is set, the inputs get one that enforces the locktime.
    ///
    /// # Errors
    /// Returns an error if `height` is `500_000_000` or greater, which Elements reads as a time.
    pub fn set_locktime_height(&self, height: u32) -> Result<(), SmplxError> {
        let locktime =
            LockTime::from_height(height).map_err(|e| SmplxError::new(format!("Invalid height: {e}")))?;

        self.lock().set_locktime(locktime);

        Ok(())
    }

    /// Sets the block time this transaction may not be mined before.
    /// Unless a sequence is set, the inputs get one that enforces the locktime.
    ///
    /// # Errors
    /// Returns an error if `time` is below `500_000_000`, which Elements reads as a height.
    pub fn set_locktime_time(&self, time: u32) -> Result<(), SmplxError> {
        let locktime = LockTime::from_time(time).map_err(|e| SmplxError::new(format!("Invalid time: {e}")))?;

        self.lock().set_locktime(locktime);

        Ok(())
    }

    /// Sets the sequence of the inputs that don't declare their own.
    pub fn set_sequence(&self, sequence: u32) {
        self.lock().set_sequence(Sequence::from_consensus(sequence));
    }

    /// Sets the sequence of input `input_index` alone, such as the relative timelock a program
    /// checks, overriding `set_sequence`.
    ///
    /// # Errors
    /// Returns an error if there is no input at `input_index`.
    pub fn set_input_sequence(&self, input_index: u32, sequence: u32) -> Result<(), SmplxError> {
        Self::partial_input_mut(&mut self.lock(), input_index)?.sequence = Some(Sequence::from_consensus(sequence));

        Ok(())
    }

    /// Sets the block height input `input_index` alone may not be mined before, overriding
    /// `set_locktime_height`. Unless a sequence is set, the inputs get one that enforces the
    /// locktime.
    ///
    /// # Errors
    /// Returns an error if there is no input at `input_index`, or if `height` is `500_000_000` or
    /// greater, which Elements reads as a time.
    pub fn set_input_locktime_height(&self, input_index: u32, height: u32) -> Result<(), SmplxError> {
        let locktime =
            LockTime::from_height(height).map_err(|e| SmplxError::new(format!("Invalid height: {e}")))?;

        Self::partial_input_mut(&mut self.lock(), input_index)?.locktime = Some(locktime);

        Ok(())
    }

    /// Sets the block time input `input_index` alone may not be mined before, overriding
    /// `set_locktime_time`. Unless a sequence is set, the inputs get one that enforces the
    /// locktime.
    ///
    /// # Errors
    /// Returns an error if there is no input at `input_index`, or if `time` is below
    /// `500_000_000`, which Elements reads as a height.
    pub fn set_input_locktime_time(&self, input_index: u32, time: u32) -> Result<(), SmplxError> {
        let locktime = LockTime::from_time(time).map_err(|e| SmplxError::new(format!("Invalid time: {e}")))?;

        Self::partial_input_mut(&mut self.lock(), input_index)?.locktime = Some(locktime);

        Ok(())
    }

    /// Gives each witness in `names` of program input `input_index` the zero value of its type.
    ///
    /// For witnesses on branches the spend doesn't take: satisfying the program needs a value for
    /// every witness it declares, and pruning drops the unused ones.
    ///
    /// Compiles the input's program, so it runs off the calling thread; await it before the next
    /// change to this builder.
    ///
    /// # Errors
    /// Returns an error if input `input_index` isn't a program input, or if its program doesn't
    /// compile or declares no witness with one of the names.
    pub async fn set_unused_witnesses(&self, input_index: u32, names: Vec<String>) -> Result<(), SmplxError> {
        let transaction = Arc::clone(&self.transaction);

        runtime::blocking(move || {
            let mut transaction = lock(&transaction);
            let program_input = transaction
                .inputs_mut()
                .get_mut(input_index as usize)
                .and_then(|input| input.program_input.as_mut())
                .ok_or_else(|| SmplxError::new(format!("Input {input_index} is not a program input.")))?;

            let types = program_input
                .program
                .get_witness_types()
                .map_err(|e| SmplxError::new(format!("Program does not compile: {e}")))?;
            let mut values: HashMap<TemplateProgramWitness, Value> = program_input
                .witness
                .iter()
                .map(|(name, value)| (name.clone(), value.clone()))
                .collect();

            for name in &names {
                let key = TemplateProgramWitness::witness_from_str(name.as_str());
                let ty = types
                    .get(&key)
                    .ok_or_else(|| SmplxError::new(format!("The program declares no witness named {name}.")))?;

                values.insert(key, zero_value(ty));
            }

            program_input.witness = WitnessValues::from_map(values);

            Ok(())
        })
        .await
    }

    /// Sets where this transaction's change should go.
    ///
    /// Left unset, change returns to the signer's own derived address.
    ///
    /// # Errors
    /// Returns an error if the script or the blinding key cannot be parsed.
    #[uniffi::method(default(blinding_key_hex = None))]
    pub fn add_change(&self, script_pubkey_hex: String, blinding_key_hex: Option<String>) -> Result<(), SmplxError> {
        let script = Script::from(
            hex::decode(script_pubkey_hex).map_err(|e| SmplxError::new(format!("Invalid change script: {e}")))?,
        );

        let mut change = ChangeOutput::new(script);

        if let Some(blinding_key) = blinding_key_hex.as_deref() {
            let key = PublicKey::from_str(blinding_key)
                .map_err(|e| SmplxError::new(format!("Invalid change blinding key: {e}")))?;

            change = change.with_blinding_key(key);
        }

        self.lock().add_change(change);

        Ok(())
    }

    /// Drops the change target, returning to the signer's own address.
    pub fn remove_change(&self) {
        self.lock().remove_change();
    }

    /// Adds a native input, spending the output at `txid:vout`.
    ///
    /// `tx_out_hex` is the consensus encoding of the output being spent, which is what the
    /// wallet already has from its own snapshot or a chain read.
    ///
    /// `blinding_secrets_json` contains the unblinded details of a confidential output:
    /// `{"asset", "assetBlindingFactor", "value", "valueBlindingFactor"}`.
    /// Write its `value` as a JSON number up to 2^53 - 1. Larger amounts must be
    /// decimal strings because JavaScript may serialize a number with different digits.
    /// The blinding factors are hex with their bytes reversed, the order Elements prints them in,
    /// so factor 1 is `01` followed by 31 zero bytes.
    ///
    /// `derivation_path` is the path of the signing key relative to the account path, such as
    /// `0/7`. Omitting it keeps the signer's default.
    ///
    /// # Errors
    /// Returns an error if the txid, the encoded output, the blinding secrets or the derivation
    /// path cannot be parsed.
    #[uniffi::method(default(blinding_secrets_json = None, derivation_path = None))]
    pub fn add_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        blinding_secrets_json: Option<String>,
        derivation_path: Option<String>,
    ) -> Result<(), SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            blinding_secrets_json.as_deref(),
            derivation_path.as_deref(),
        )?;

        self.lock().add_input(input, Some(NativeSignature::Ecdsa));

        Ok(())
    }

    /// Adds a native input that also creates a new asset.
    ///
    /// # Errors
    /// Returns an error if the txid, the encoded output or the issuer contract cannot be parsed,
    /// if either issuance amount exceeds `i64::MAX`, or if both are zero.
    #[uniffi::method(default(issuer_contract_hex = None, blinding_secrets_json = None, derivation_path = None))]
    #[allow(clippy::too_many_arguments)]
    pub fn add_issuance_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        asset_amount_sats: u64,
        inflation_amount_sats: u64,
        issuer_contract_hex: Option<String>,
        blinding_secrets_json: Option<String>,
        derivation_path: Option<String>,
    ) -> Result<SmplxIssuanceDetails, SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            blinding_secrets_json.as_deref(),
            derivation_path.as_deref(),
        )?;
        let issuance = issuance(asset_amount_sats, inflation_amount_sats, issuer_contract_hex.as_deref())?;

        let details = self
            .lock()
            .add_issuance_input(input, issuance, Some(NativeSignature::Ecdsa));

        Ok(SmplxIssuanceDetails::from(&details))
    }

    /// Adds a native input that spends an output holding the reissuance token and mints
    /// `asset_amount_sats` more units of the asset.
    ///
    /// Pass the entropy as `SmplxIssuanceDetails.asset_entropy` returns it for the first issuance:
    /// hex with its bytes reversed, the order Elements prints it in.
    /// Pass the unblinded token details as `blinding_secrets_json`. The method checks
    /// that the claimed asset ID matches the token derived from the entropy. Write `value` as a
    /// decimal string if it exceeds 2^53 - 1.
    ///
    /// The token's asset must be confidential. Elements uses its asset blinding
    /// factor as the reissuance nonce. An explicit asset has a zero nonce, which
    /// creates a different asset.
    ///
    /// This method supports tokens from explicit-amount issuances, including
    /// those created by `add_issuance_input`.
    ///
    /// # Errors
    /// Returns an error for invalid input data, an amount outside 1..=`i64::MAX`,
    /// a claimed token asset that does not match the entropy, or a token with a zero asset blinding factor.
    #[uniffi::method(default(derivation_path = None))]
    #[allow(clippy::too_many_arguments)]
    pub fn add_reissuance_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        asset_amount_sats: u64,
        asset_entropy: String,
        blinding_secrets_json: String,
        derivation_path: Option<String>,
    ) -> Result<SmplxIssuanceDetails, SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            Some(&blinding_secrets_json),
            derivation_path.as_deref(),
        )?;
        let reissuance = reissuance(&input, asset_amount_sats, &asset_entropy)?;

        let details = self
            .lock()
            .add_issuance_input(input, reissuance, Some(NativeSignature::Ecdsa));

        Ok(SmplxIssuanceDetails::from(&details))
    }

    /// Adds an input that spends an output locked by a Simplicity program.
    ///
    /// `arguments_json`, `extra_leaves_json` and `include_debug_symbols` describe the program as
    /// `SmplxProgram`'s constructor does. The program is not compiled here.
    ///
    /// `witness_json` carries the witness values in `SimplicityHL` `.wit` shape.
    /// Passing `None` leaves them unset.
    ///
    /// `program_signature` names the witness the signer fills with a Schnorr signature over this
    /// transaction, such as `SIGNATURE`, or a place inside it, such as `SIGNATURE.Left.1`.
    /// Leaving it `None` means the program needs no signature.
    ///
    /// `blinding_secrets_json` contains the unblinded details of a confidential output, as in
    /// `add_input`.
    ///
    /// `derivation_path` is the path of the key that signature is made with, relative to the
    /// account path. Omitting it keeps the signer's default.
    ///
    /// # Errors
    /// Returns an error if the txid, the encoded output, the arguments, the witness, the
    /// blinding secrets, the extra leaves or the derivation path cannot be parsed.
    #[uniffi::method(default(
        arguments_json = None,
        witness_json = None,
        program_signature = None,
        blinding_secrets_json = None,
        extra_leaves_json = None,
        include_debug_symbols = None,
        derivation_path = None
    ))]
    #[allow(clippy::too_many_arguments)]
    pub fn add_program_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        source: String,
        arguments_json: Option<String>,
        witness_json: Option<String>,
        program_signature: Option<String>,
        blinding_secrets_json: Option<String>,
        extra_leaves_json: Option<String>,
        include_debug_symbols: Option<bool>,
        derivation_path: Option<String>,
    ) -> Result<(), SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            blinding_secrets_json.as_deref(),
            derivation_path.as_deref(),
        )?;
        let program = program_input(
            &source,
            arguments_json.as_deref(),
            witness_json.as_deref(),
            extra_leaves_json.as_deref(),
            include_debug_symbols,
        )?;

        self.lock()
            .add_program_input(input, program, parse_program_signature(program_signature.as_deref()));

        Ok(())
    }

    /// Adds a program input, as `add_program_input` does, that also creates a new asset.
    ///
    /// The program half is the same as `add_program_input` and
    /// the issuance half the same as `add_issuance_input`.
    ///
    /// # Errors
    /// Returns an error if the txid, the encoded output, the arguments, the witness, the
    /// issuer contract, the blinding secrets or the derivation path cannot be parsed, if either
    /// issuance amount exceeds `i64::MAX`, or if both are zero.
    #[uniffi::method(default(
        issuer_contract_hex = None,
        blinding_secrets_json = None,
        extra_leaves_json = None,
        include_debug_symbols = None,
        derivation_path = None
    ))]
    #[allow(clippy::too_many_arguments)]
    pub fn add_program_issuance_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        source: String,
        arguments_json: Option<String>,
        witness_json: Option<String>,
        program_signature: Option<String>,
        asset_amount_sats: u64,
        inflation_amount_sats: u64,
        issuer_contract_hex: Option<String>,
        blinding_secrets_json: Option<String>,
        extra_leaves_json: Option<String>,
        include_debug_symbols: Option<bool>,
        derivation_path: Option<String>,
    ) -> Result<SmplxIssuanceDetails, SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            blinding_secrets_json.as_deref(),
            derivation_path.as_deref(),
        )?;
        let issuance = issuance(asset_amount_sats, inflation_amount_sats, issuer_contract_hex.as_deref())?;
        let program = program_input(
            &source,
            arguments_json.as_deref(),
            witness_json.as_deref(),
            extra_leaves_json.as_deref(),
            include_debug_symbols,
        )?;

        let details = self.lock().add_program_issuance_input(
            input,
            program,
            issuance,
            parse_program_signature(program_signature.as_deref()),
        );

        Ok(SmplxIssuanceDetails::from(&details))
    }

    /// Adds a program input, as `add_program_input` does, that spends an output holding the
    /// reissuance token and mints `asset_amount_sats` more units of the asset.
    ///
    /// The program half is the same as `add_program_input` and the reissuance half the same as
    /// `add_reissuance_input`, including the unblinded token details in `blinding_secrets_json`.
    ///
    /// # Errors
    /// Returns an error for invalid input data, an amount outside 1..=`i64::MAX`, a claimed token
    /// asset that does not match the entropy, or a token with a zero asset blinding factor.
    #[uniffi::method(default(extra_leaves_json = None, include_debug_symbols = None, derivation_path = None))]
    #[allow(clippy::too_many_arguments)]
    pub fn add_program_reissuance_input(
        &self,
        txid: String,
        vout: u32,
        tx_out_hex: String,
        source: String,
        arguments_json: Option<String>,
        witness_json: Option<String>,
        program_signature: Option<String>,
        asset_amount_sats: u64,
        asset_entropy: String,
        blinding_secrets_json: String,
        extra_leaves_json: Option<String>,
        include_debug_symbols: Option<bool>,
        derivation_path: Option<String>,
    ) -> Result<SmplxIssuanceDetails, SmplxError> {
        let input = partial_input(
            &txid,
            vout,
            &tx_out_hex,
            Some(&blinding_secrets_json),
            derivation_path.as_deref(),
        )?;
        let reissuance = reissuance(&input, asset_amount_sats, &asset_entropy)?;
        let program = program_input(
            &source,
            arguments_json.as_deref(),
            witness_json.as_deref(),
            extra_leaves_json.as_deref(),
            include_debug_symbols,
        )?;

        let details = self.lock().add_program_issuance_input(
            input,
            program,
            reissuance,
            parse_program_signature(program_signature.as_deref()),
        );

        Ok(SmplxIssuanceDetails::from(&details))
    }

    /// Removes input `input_index`, with everything set on that input. The inputs after the
    /// removed one move down by one index.
    ///
    /// # Errors
    /// Returns an error if there is no input at `input_index`.
    pub fn remove_input(&self, input_index: u32) -> Result<(), SmplxError> {
        self.lock()
            .remove_input(input_index as usize)
            .map(|_| ())
            .ok_or_else(|| SmplxError::new(format!("There is no input at index {input_index}.")))
    }

    /// Adds an output paying `amount_sats` of `asset_hex` to `script_pubkey_hex`.
    ///
    /// A blinding key makes the output confidential, whatever its script.
    ///
    /// `asset_blinding_factor_hex` and `value_blinding_factor_hex` choose the factors the output is
    /// blinded with, instead of random ones. They are hex with their bytes reversed, the order
    /// Elements prints them in, so factor 1 is `01` followed by 31 zero bytes. A chosen factor
    /// needs a blinding key, and at least one blinded output, normally the change, must leave its
    /// value factor unchosen so that the signer can balance the transaction.
    ///
    /// # Errors
    /// Returns an error if the script, asset id, blinding key or a blinding factor cannot be
    /// parsed, or if the amount exceeds `i64::MAX`.
    #[uniffi::method(default(
        blinding_key_hex = None,
        asset_blinding_factor_hex = None,
        value_blinding_factor_hex = None
    ))]
    pub fn add_output(
        &self,
        script_pubkey_hex: String,
        amount_sats: u64,
        asset_hex: String,
        blinding_key_hex: Option<String>,
        asset_blinding_factor_hex: Option<String>,
        value_blinding_factor_hex: Option<String>,
    ) -> Result<(), SmplxError> {
        if i64::try_from(amount_sats).is_err() {
            return Err(SmplxError::new("output amount must not exceed i64::MAX"));
        }

        let script = Script::from(
            hex::decode(script_pubkey_hex).map_err(|e| SmplxError::new(format!("Invalid script: {e}")))?,
        );
        let asset = AssetId::from_str(&asset_hex).map_err(|e| SmplxError::new(format!("Invalid asset id: {e}")))?;

        let mut output = PartialOutput::new(script, amount_sats, asset);

        if let Some(blinding_key) = blinding_key_hex.as_deref() {
            let key = PublicKey::from_str(blinding_key)
                .map_err(|e| SmplxError::new(format!("Invalid blinding key: {e}")))?;

            output = output.with_blinding_key(key);
        }

        if let Some(asset_bf) = asset_blinding_factor_hex.as_deref() {
            let factor = AssetBlindingFactor::from_str(asset_bf)
                .map_err(|e| SmplxError::new(format!("Invalid asset blinding factor: {e}")))?;

            output = output.with_asset_blinding_factor(factor);
        }

        if let Some(value_bf) = value_blinding_factor_hex.as_deref() {
            let factor = ValueBlindingFactor::from_str(value_bf)
                .map_err(|e| SmplxError::new(format!("Invalid value blinding factor: {e}")))?;

            output = output.with_value_blinding_factor(factor);
        }

        self.lock().add_output(output);

        Ok(())
    }

    /// Removes output `output_index`. The outputs after the removed one move down by one index.
    ///
    /// # Errors
    /// Returns an error if there is no output at `output_index`.
    pub fn remove_output(&self, output_index: u32) -> Result<(), SmplxError> {
        self.lock()
            .remove_output(output_index as usize)
            .map(|_| ())
            .ok_or_else(|| SmplxError::new(format!("There is no output at index {output_index}.")))
    }

    /// How many inputs this transaction currently carries.
    #[must_use]
    pub fn input_count(&self) -> u32 {
        count(self.lock().n_inputs())
    }

    /// How many outputs this transaction currently carries.
    #[must_use]
    pub fn output_count(&self) -> u32 {
        count(self.lock().n_outputs())
    }
}

impl Default for SmplxTransactionBuilder {
    fn default() -> Self {
        Self::new()
    }
}

impl SmplxTransactionBuilder {
    /// A copy of the transaction as assembled so far, for the signer to work on off-thread.
    pub(crate) fn snapshot(&self) -> FinalTransaction {
        self.lock().clone()
    }

    fn lock(&self) -> MutexGuard<'_, FinalTransaction> {
        lock(&self.transaction)
    }

    fn partial_input_mut(
        transaction: &mut FinalTransaction,
        input_index: u32,
    ) -> Result<&mut PartialInput, SmplxError> {
        transaction
            .inputs_mut()
            .get_mut(input_index as usize)
            .map(|input| &mut input.partial_input)
            .ok_or_else(|| SmplxError::new(format!("There is no input at index {input_index}.")))
    }
}

/// Every change to the transaction completes or fails before it is visible, so a panic elsewhere
/// cannot leave it half-written: a poisoned lock is still safe to use.
fn lock(transaction: &Mutex<FinalTransaction>) -> MutexGuard<'_, FinalTransaction> {
    transaction.lock().unwrap_or_else(PoisonError::into_inner)
}

fn count(n: usize) -> u32 {
    u32::try_from(n).unwrap_or(u32::MAX)
}

fn partial_input(
    txid: &str,
    vout: u32,
    tx_out_hex: &str,
    secrets_json: Option<&str>,
    derivation_path: Option<&str>,
) -> Result<PartialInput, SmplxError> {
    let input = PartialInput::new(utxo(txid, vout, tx_out_hex, secrets_json)?);

    let Some(path) = derivation_path else {
        return Ok(input);
    };

    let path = relative_path(path).map_err(|e| SmplxError::new(format!("Invalid derivation path: {e}")))?;

    Ok(input.with_derivation_path(path))
}

fn program_input(
    source: &str,
    arguments_json: Option<&str>,
    witness_json: Option<&str>,
    extra_leaves_json: Option<&str>,
    include_debug_symbols: Option<bool>,
) -> Result<ProgramInput, SmplxError> {
    let witness = match witness_json {
        Some(json) if !json.trim().is_empty() => serde_json::from_str::<WitnessValues>(json)
            .map_err(|e| SmplxError::new(format!("Invalid witness values: {e}")))?,
        _ => WitnessValues::default(),
    };

    Ok(ProgramInput {
        program: Box::new(sdk_program(source, arguments_json, extra_leaves_json, include_debug_symbols)?),
        witness,
    })
}

/// Which signature a program input needs: a witness name like `SIGNATURE`, or a witness path
/// like `SIGNATURE.Left.Right.1` when the signature sits inside the field.
///
/// `None` means no signature is required.
fn parse_program_signature(program_signature: Option<&str>) -> Option<ProgramSignature> {
    let mut segments = program_signature?
        .split('.')
        .map(str::trim)
        .filter(|part| !part.is_empty());

    Some(ProgramSignature::new(segments.next()?).at_path(segments))
}

/// An issuance of `asset_amount_sats` of a new asset and `inflation_amount_sats` of its
/// reissuance token, committing to `issuer_contract_hex`.
fn issuance(
    asset_amount_sats: u64,
    inflation_amount_sats: u64,
    issuer_contract_hex: Option<&str>,
) -> Result<IssuanceInput, SmplxError> {
    if i64::try_from(asset_amount_sats).is_err() {
        return Err(SmplxError::new("asset issuance amount must not exceed i64::MAX"));
    }
    if i64::try_from(inflation_amount_sats).is_err() {
        return Err(SmplxError::new("inflation amount must not exceed i64::MAX"));
    }
    if asset_amount_sats == 0 && inflation_amount_sats == 0 {
        return Err(SmplxError::new(
            "an issuance must create the asset, its reissuance token, or both",
        ));
    }

    let contract = issuer_contract(issuer_contract_hex)
        .map_err(|e| SmplxError::new(format!("Invalid issuer contract: {e}")))?;

    Ok(IssuanceInput::new_issuance(
        asset_amount_sats,
        inflation_amount_sats,
        contract,
    ))
}

/// A reissuance of `asset_amount_sats` by `input`, which must hold the blinded reissuance
/// token of `asset_entropy`.
fn reissuance(input: &PartialInput, asset_amount_sats: u64, asset_entropy: &str) -> Result<IssuanceInput, SmplxError> {
    if asset_amount_sats == 0 || i64::try_from(asset_amount_sats).is_err() {
        return Err(SmplxError::new("reissuance amount must be between 1 and i64::MAX"));
    }

    let entropy = AssetEntropy::from_str(asset_entropy)
        .map_err(|e| SmplxError::new(format!("the entropy is not 32 bytes of hex: {e}")))?;
    let secrets = input
        .secrets
        .ok_or_else(|| SmplxError::new("the token output has no blinding secrets"))?;
    let token = AssetId::reissuance_token_from_entropy(entropy, false);

    if secrets.asset != token {
        return Err(SmplxError::new(format!(
            "the output holds {}, not the reissuance token {token}",
            secrets.asset
        )));
    }
    if secrets.asset_bf == AssetBlindingFactor::zero() {
        return Err(SmplxError::new(
            "the token's asset blinding factor is zero, which Elements reads as a new issuance of another asset",
        ));
    }

    Ok(IssuanceInput::new_reissuance(
        asset_amount_sats,
        entropy.to_byte_array(),
    ))
}

/// The issuer contract hash an issuance commits to, all zeroes when none is given.
fn issuer_contract(written: Option<&str>) -> Result<[u8; 32], String> {
    match written.map(str::trim).filter(|hex_id| !hex_id.is_empty()) {
        Some(hex_id) if hex_id.len() != 64 => Err("a contract hash is 64 hex characters".to_string()),
        Some(hex_id) => ContractHash::from_str(hex_id)
            .map(ContractHash::to_byte_array)
            .map_err(|e| e.to_string()),
        None => Ok([0_u8; 32]),
    }
}

fn utxo(txid: &str, vout: u32, tx_out_hex: &str, secrets_json: Option<&str>) -> Result<UTXO, SmplxError> {
    let outpoint = OutPoint {
        txid: Txid::from_str(txid).map_err(|e| SmplxError::new(format!("Invalid txid: {e}")))?,
        vout,
    };

    let bytes = hex::decode(tx_out_hex).map_err(|e| SmplxError::new(format!("Invalid output encoding: {e}")))?;
    let txout: TxOut =
        elements::encode::deserialize(&bytes).map_err(|e| SmplxError::new(format!("Invalid output: {e}")))?;

    Ok(UTXO {
        outpoint,
        secrets: secrets_json
            .map(blinding_secrets)
            .transpose()
            .map_err(|e| SmplxError::new(format!("Invalid blinding secrets: {e}")))?,
        txout,
    })
}

fn blinding_secrets(secrets_json: &str) -> Result<TxOutSecrets, String> {
    let parsed: serde_json::Value = serde_json::from_str(secrets_json).map_err(|e| e.to_string())?;

    let field = |name: &str| -> Result<String, String> {
        parsed
            .get(name)
            .and_then(serde_json::Value::as_str)
            .map(ToString::to_string)
            .ok_or_else(|| format!("no \"{name}\""))
    };

    let value = exact_amount(parsed.get("value").ok_or_else(|| "no \"value\"".to_string())?)?;

    Ok(TxOutSecrets::new(
        AssetId::from_str(&field("asset")?).map_err(|e| e.to_string())?,
        AssetBlindingFactor::from_str(&field("assetBlindingFactor")?).map_err(|e| e.to_string())?,
        value,
        ValueBlindingFactor::from_str(&field("valueBlindingFactor")?).map_err(|e| e.to_string())?,
    ))
}

/// Reads a safe JSON integer or a decimal string.
///
/// JavaScript may change the decimal digits of numbers above 2^53 - 1 when it
/// serializes them to JSON. Write larger values as strings containing only
/// decimal digits with no sign, spaces or leading zeroes.
fn exact_amount(value: &serde_json::Value) -> Result<u64, String> {
    match value {
        serde_json::Value::Number(number) => {
            let amount = number
                .as_u64()
                .ok_or_else(|| format!("{number} is not a whole number of satoshis"))?;

            if amount > 9_007_199_254_740_991 {
                return Err(format!(
                    "{number} exceeds JavaScript's safe integer limit. Use a decimal string"
                ));
            }

            Ok(amount)
        }
        serde_json::Value::String(digits) => {
            let canonical = !digits.is_empty()
                && digits.bytes().all(|byte| byte.is_ascii_digit())
                && (digits == "0" || !digits.starts_with('0'));

            if !canonical {
                return Err(format!("\"{digits}\" is not a decimal amount"));
            }

            digits.parse().map_err(|e| format!("\"{digits}\": {e}"))
        }
        other => Err(format!("{other} is not an amount")),
    }
}

fn relative_path(path: &str) -> Result<DerivationPath, String> {
    let path = DerivationPath::from_str(path).map_err(|e| e.to_string())?;

    SdkSigner::check_derivation_path(&path).map_err(|e| e.to_string())?;

    Ok(path)
}

fn zero_value(ty: &ResolvedType) -> Value {
    let zero = simplicityhl::simplicity::Value::zero(StructuralType::from(ty).as_ref());

    Value::reconstruct(&StructuralValue::from(zero), ty).expect("a zero value has its own type")
}

#[cfg(test)]
mod tests;
