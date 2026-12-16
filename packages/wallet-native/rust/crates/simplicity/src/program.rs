// Adapted from Simplex's smplx-wasm crate (MIT).
use std::collections::BTreeMap;
use std::sync::Arc;

use serde::Serialize;
use simplicityhl::ast::ElementsJetHinter;
use simplicityhl::{Arguments, ResolvedType, TemplateAst, TemplateProgramWitness, UnstableFeatures};
use smplx_sdk::program::Program as SdkProgram;

use super::SmplxError;
use super::network::network_from_str;
use wallet_native_runtime as runtime;

/// A `SimplicityHL` program. Constructing one only stores its source; the getters compile it
/// (once, then cached) off the calling thread.
#[derive(uniffi::Object)]
pub struct SmplxProgram {
    program: Arc<SdkProgram>,
}

#[uniffi::export]
impl SmplxProgram {
    /// Creates a program from `SimplicityHL` source text delivered at runtime.
    ///
    /// `arguments_json` carries the program's compile-time parameters.
    ///
    /// Shape: `{"NAME": {"value": "0x…", "type": "Pubkey"}}`.
    /// Pass `None` for a program that declares no parameters.
    ///
    /// `extra_leaves_json` is a JSON array of hex strings, each an encoded taproot
    /// leaf payload appended to the tree in declaration order.
    ///
    /// `include_debug_symbols` overrides whether the program compiles with debug symbols, which
    /// change its CMR and address.
    ///
    /// # Errors
    /// Returns an error if the arguments are not valid `SimplicityHL` argument JSON, or if the
    /// extra leaves are not a JSON array of 32-byte hex strings.
    #[uniffi::constructor(default(arguments_json = None, extra_leaves_json = None, include_debug_symbols = None))]
    pub fn new(
        source: String,
        arguments_json: Option<String>,
        extra_leaves_json: Option<String>,
        include_debug_symbols: Option<bool>,
    ) -> Result<Self, SmplxError> {
        Ok(Self {
            program: Arc::new(sdk_program(
                &source,
                arguments_json.as_deref(),
                extra_leaves_json.as_deref(),
                include_debug_symbols,
            )?),
        })
    }

    /// Compiles the program and returns its Commitment Merkle Root as lowercase hex.
    ///
    /// # Errors
    /// Returns an error if the source fails to compile.
    pub async fn cmr(&self) -> Result<String, SmplxError> {
        self.compiled(|program| hex::encode(program.get_cmr())).await
    }

    /// Compiles the program and returns the tapleaf hash of its Simplicity script, as hex.
    ///
    /// # Errors
    /// Returns an error if the source fails to compile.
    pub async fn tapleaf_hash(&self) -> Result<String, SmplxError> {
        self.compiled(|program| hex::encode(program.get_tapleaf_hash())).await
    }

    /// Compiles the program and returns the `scriptPubKey` its funds are locked with, as hex.
    ///
    /// # Errors
    /// Returns an error if the network name is unknown or the source fails to compile.
    pub async fn script_pubkey(&self, network: String) -> Result<String, SmplxError> {
        let network = network_from_str(&network)?;

        self.compiled(move |program| hex::encode(program.get_script_pubkey(&network).as_bytes()))
            .await
    }

    /// Compiles the program and returns its `scriptPubKey` hash.
    ///
    /// # Errors
    /// Returns an error if the network name is unknown or the source fails to compile.
    pub async fn script_hash(&self, network: String) -> Result<String, SmplxError> {
        let network = network_from_str(&network)?;

        self.compiled(move |program| hex::encode(program.get_script_hash(&network)))
            .await
    }

    /// Compiles the program and returns the taproot address its funds would sit at.
    ///
    /// # Errors
    /// Returns an error if the network name is unknown or the source fails to compile.
    pub async fn tr_address(&self, network: String) -> Result<String, SmplxError> {
        let network = network_from_str(&network)?;

        self.compiled(move |program| program.get_tr_address(&network).to_string())
            .await
    }
}

impl SmplxProgram {
    /// Compiles the program on the blocking pool, then reads `read` from it. The SDK getters
    /// panic on a program that does not compile, so compilation is checked first.
    async fn compiled<T, F>(&self, read: F) -> Result<T, SmplxError>
    where
        F: FnOnce(&SdkProgram) -> T + Send + 'static,
        T: Send + 'static,
    {
        let program = Arc::clone(&self.program);

        runtime::blocking(move || {
            program
                .get_argument_types()
                .map_err(|e| SmplxError::new(format!("Program does not compile: {e}")))?;

            Ok(read(&program))
        })
        .await
    }
}

/// The parameters and witnesses a program source declares, as JSON of name to type.
///
/// Shape: `{"parameters": {"NAME": "u64"}, "witnesses": {"PATH": "Either<(), ()>"}}`.
/// Each type reads back as the `type` of argument and witness JSON.
///
/// Replaces the wasm API's static `Program.abi(source)`.
///
/// # Errors
/// Returns an error if the source does not parse or does not type-check.
#[uniffi::export]
pub async fn smplx_program_abi(source: String) -> Result<String, SmplxError> {
    runtime::blocking(move || {
        let abi = ProgramAbi::from_source(&source).map_err(SmplxError::new)?;

        serde_json::to_string(&abi)
            .map_err(|e| SmplxError::new(format!("Cannot report the program's interface: {e}")))
    })
    .await
}

/// Builds an SDK program from source text, argument JSON and extra-leaf JSON, without
/// compiling it.
pub(crate) fn sdk_program(
    source: &str,
    arguments_json: Option<&str>,
    extra_leaves_json: Option<&str>,
    include_debug_symbols: Option<bool>,
) -> Result<SdkProgram, SmplxError> {
    let arguments = match arguments_json {
        Some(json) if !json.trim().is_empty() => serde_json::from_str::<Arguments>(json)
            .map_err(|e| SmplxError::new(format!("Invalid program arguments: {e}")))?,
        _ => Arguments::default(),
    };

    let mut program = SdkProgram::new(Arc::<str>::from(source), arguments);

    if let Some(include) = include_debug_symbols {
        program = program.with_debug_symbols(include);
    }

    if let Some(json) = extra_leaves_json.filter(|json| !json.trim().is_empty()) {
        let leaves = state_leaves(json).map_err(SmplxError::new)?;

        program = program.with_storage_capacity(leaves.len());

        for (index, leaf) in leaves.into_iter().enumerate() {
            program.set_storage_at(index, leaf);
        }
    }

    Ok(program)
}

fn state_leaves(json: &str) -> Result<Vec<Vec<u8>>, String> {
    let declared: Vec<String> = serde_json::from_str(json).map_err(|e| format!("Invalid extra leaves: {e}"))?;

    if declared.len() > SdkProgram::MAX_STORAGE_SLOTS {
        return Err(format!(
            "A program holds at most {} extra leaves, and this one has {}",
            SdkProgram::MAX_STORAGE_SLOTS,
            declared.len()
        ));
    }
    let mut leaves = Vec::with_capacity(declared.len());

    for (index, leaf) in declared.iter().enumerate() {
        let bytes = hex::decode(leaf.strip_prefix("0x").unwrap_or(leaf))
            .map_err(|e| format!("Extra leaf {index} is not hex: {e}"))?;

        if bytes.len() != SdkProgram::STORAGE_SLOT_BYTES {
            return Err(format!(
                "Extra leaf {index} is {} bytes, and a leaf is {}. A program reads its state in \
                 {}-byte steps, so a leaf of any other width commits to something the program \
                 cannot read back.",
                bytes.len(),
                SdkProgram::STORAGE_SLOT_BYTES,
                SdkProgram::STORAGE_SLOT_BYTES,
            ));
        }

        leaves.push(bytes);
    }

    Ok(leaves)
}

/// The parameter and witness types of a program, each keyed by name.
#[derive(Serialize)]
struct ProgramAbi {
    parameters: BTreeMap<String, String>,
    witnesses: BTreeMap<String, String>,
}

impl ProgramAbi {
    fn from_source(source: &str) -> Result<Self, String> {
        let template = TemplateAst::new_with_unstable(
            Arc::<str>::from(source),
            &UnstableFeatures::all(),
            Box::new(ElementsJetHinter),
        )
        .map_err(|e| format!("Program does not compile: {e}"))?;

        Ok(Self {
            parameters: Self::named(template.parameters().iter()),
            witnesses: Self::named(template.witness_types().iter()),
        })
    }

    fn named<'a>(
        declared: impl Iterator<Item = (&'a TemplateProgramWitness, &'a ResolvedType)>,
    ) -> BTreeMap<String, String> {
        declared
            .map(|(name, ty)| (name.as_ref().to_string(), ty.to_string()))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use simplicityhl::ast::ElementsJetHinter;
    use simplicityhl::{Arguments, CompiledProgram, WitnessValues};

    use super::super::block_on;
    use super::{ProgramAbi, SmplxProgram, smplx_program_abi, state_leaves};

    const TRIVIAL: &str = "fn main() { }";

    const SIGNED: &str = "fn main() {
        let key: Pubkey = param::KEY;
        let signature: Signature = witness::SIGNATURE;

        match witness::PATH {
            Left(unit: ()) => jet::bip_0340_verify((key, jet::sig_all_hash()), signature),
            Right(unit: ()) => {},
        }
    }";

    fn abi(source: &str) -> serde_json::Value {
        serde_json::from_str(&block_on(smplx_program_abi(source.to_string())).expect("a program that compiles"))
            .expect("JSON")
    }

    fn program(extra_leaves_json: Option<String>) -> SmplxProgram {
        SmplxProgram::new(TRIVIAL.to_string(), None, extra_leaves_json, None).expect("a program")
    }

    #[test]
    fn short_state_leaf_is_rejected() {
        let refused = state_leaves("[\"00\"]").expect_err("a one byte leaf");

        assert!(refused.contains("is 1 bytes, and a leaf is 32"), "{refused}");
    }

    #[test]
    fn non_hex_state_leaf_is_rejected() {
        assert!(state_leaves("[\"nonsense\"]").is_err());
    }

    #[test]
    fn state_leaves_keep_their_order() {
        let read = state_leaves(&format!("[\"{}\", \"0x{}\"]", "00".repeat(32), "11".repeat(32)))
            .expect("two full leaves");

        assert_eq!(read, vec![vec![0x00; 32], vec![0x11; 32]]);
    }

    #[test]
    fn too_many_state_leaves_are_rejected_not_panicked_on() {
        let leaves: Vec<String> = (0..=128).map(|_| "00".repeat(32)).collect();
        let json = serde_json::to_string(&leaves).expect("JSON");

        assert!(SmplxProgram::new(TRIVIAL.to_string(), None, Some(json), None).is_err());
    }

    #[test]
    fn state_leaf_changes_the_address_but_not_the_cmr() {
        let leaf = "00".repeat(32);
        let other = format!("{}01", "00".repeat(31));

        let plain = program(None);
        let stateful = program(Some(format!("[\"{leaf}\"]")));
        let moved = program(Some(format!("[\"{other}\"]")));

        let network = || "liquidtestnet".to_string();

        block_on(async {
            assert_ne!(
                plain.tr_address(network()).await.unwrap(),
                stateful.tr_address(network()).await.unwrap()
            );
            assert_ne!(
                stateful.tr_address(network()).await.unwrap(),
                moved.tr_address(network()).await.unwrap()
            );
            // The program is the same, only the address changes.
            assert_eq!(stateful.cmr().await.unwrap(), moved.cmr().await.unwrap());
            assert_eq!(
                stateful.tapleaf_hash().await.unwrap(),
                moved.tapleaf_hash().await.unwrap()
            );
        });
    }

    #[test]
    fn script_hash_is_the_sha256_of_the_script_pubkey() {
        use simplicityhl::elements::hashes::sha256;

        let program = program(None);
        let (script, hash) = block_on(async {
            (
                program.script_pubkey("liquid".to_string()).await.unwrap(),
                program.script_hash("liquid".to_string()).await.unwrap(),
            )
        });

        let digest = sha256::Hash::hash(&hex::decode(script).unwrap()).to_byte_array();

        assert_eq!(hash, hex::encode(digest));
    }

    #[test]
    fn program_that_does_not_compile_is_an_error_not_a_panic() {
        let broken = SmplxProgram::new("fn main(".to_string(), None, None, None).expect("only stored");

        let refused = block_on(broken.cmr()).expect_err("a program that does not parse");

        assert!(refused.to_string().starts_with("Program does not compile"), "{refused}");
    }

    #[test]
    fn unknown_network_is_rejected() {
        assert!(block_on(program(None).tr_address("bitcoin".to_string())).is_err());
    }

    #[test]
    fn abi_reports_parameters_and_witnesses() {
        let reported = abi(SIGNED);

        assert_eq!(reported["parameters"], serde_json::json!({"KEY": "u256"}));
        assert_eq!(
            reported["witnesses"],
            serde_json::json!({"PATH": "Either<(), ()>", "SIGNATURE": "[u8; 64]"})
        );
    }

    #[test]
    fn abi_types_read_back_as_argument_and_witness_types() {
        let reported = abi(SIGNED);
        let (parameters, witnesses) = (&reported["parameters"], &reported["witnesses"]);

        let arguments = serde_json::json!({
            "KEY": {"type": parameters["KEY"], "value": format!("0x{}", "00".repeat(32))},
        });
        let witness = serde_json::json!({
            "PATH": {"type": witnesses["PATH"], "value": "Right(())"},
            "SIGNATURE": {"type": witnesses["SIGNATURE"], "value": format!("0x{}", "00".repeat(64))},
        });

        let arguments: Arguments = serde_json::from_str(&arguments.to_string()).expect("arguments typed as reported");
        let witness: WitnessValues =
            serde_json::from_str(&witness.to_string()).expect("witness values typed as reported");

        CompiledProgram::new(SIGNED, arguments, false, Box::new(ElementsJetHinter))
            .expect("the program compiles")
            .satisfy(witness)
            .expect("the witness satisfies the program");
    }

    #[test]
    fn abi_of_a_program_that_does_not_parse_is_refused() {
        let refused = ProgramAbi::from_source("fn main(")
            .err()
            .expect("an unparsable program");

        assert!(refused.starts_with("Program does not compile"), "{refused}");
    }
}
