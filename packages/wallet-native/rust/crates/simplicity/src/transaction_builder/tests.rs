// Adapted from Simplex's smplx-wasm crate (MIT).
use std::str::FromStr;
use std::sync::Arc;

use simplicityhl::elements::confidential::{Asset, AssetBlindingFactor, Value, ValueBlindingFactor};
use simplicityhl::elements::secp256k1_zkp::SECP256K1;
use simplicityhl::elements::{
    AssetBlindingNonce, AssetEntropy, AssetId, ContractHash, LockTime, OutPoint, Script, Sequence, TxOut,
    TxOutSecrets, Txid,
};
use smplx_sdk::provider::SimplicityNetwork;
use smplx_sdk::transaction::{IssuanceDetails as SdkIssuanceDetails, PartialInput, UTXO};
use smplx_sdk::utils::asset_entropy;

use super::super::block_on;
use super::super::issuance_details::SmplxIssuanceDetails;
use super::super::program::SmplxProgram;
use super::super::signer::smplx_estimate_strict_fee;
use super::super::SmplxError;
use super::{SmplxTransactionBuilder, blinding_secrets, exact_amount, issuer_contract, relative_path};

const TRIVIAL: &str = "fn main() { }";

const ON_CHAIN: [(&str, u32, &str, &str, &str); 4] = [
    (
        "9596d259270ef5bac0020435e6d859aea633409483ba64e232b8ba04ce288668",
        0,
        "3c7f0a53c2ff5b99590620d7f6604a7a3a7bfbaaa6aa61f7bfc7833ca03cde82",
        "ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2",
        "59fe4d2127ba9f16bd6850a3e6271a166e7ed2e1669f6c107d655791c94ee98f",
    ),
    (
        "fc2535f2e4fc2ef1d19b832248e3edc2c3f4c4e3ee9c2bc51777bd738a6f9582",
        10,
        "d6cb01732239e8c317699c33ef525a8a1419ebf9a2ad318edbf8135f1665a773",
        "123465c803ae336c62180e52d94ee80d80828db54df9bedbb9860060f49de2eb",
        "2f7179e260a8046f02be25dec6abcf0a2c1bd3e6e13dd29ed67570e1e71a55b7",
    ),
    (
        "839e819d74ac98110fce63a3dab3a1075bbddcad811e0e125641989581919ab0",
        1,
        "56cbf179ec75145ef54d88ff50284175852f926bf2d8d06f3e2deedbdf623779",
        "4d4354944366ea1e33f27c37fec97504025d6062c551208f68597d1ed40ec53e",
        "bc1e0094f30bc863610baf601ede6b3dda5cdb1b7d1a7831c93f011282924da3",
    ),
    (
        "27e6bd36daef786775768a6b106053d0f2f10e03b6f278715931caa00662138d",
        3,
        "6e8198a20900717b87437261967214e2af0bb4d73c1134580b25ec597887203a",
        "beebee1a548fbb20280e539b697de076d87859a25c2983ebc55f2d8bec40abc3",
        "fc061c7585a4f166d251ef4f5afd7c63e33358582426f06070cfb286249926cb",
    ),
];

fn txid0() -> String {
    ON_CHAIN[0].0.to_string()
}

fn report_for(txid: &str, vout: u32, contract: &str) -> SmplxIssuanceDetails {
    let outpoint = OutPoint {
        txid: Txid::from_str(txid).expect("a chain vector's txid"),
        vout,
    };
    let entropy = asset_entropy(
        &outpoint,
        issuer_contract(Some(contract)).expect("a chain vector's contract"),
    );

    SmplxIssuanceDetails::from(&SdkIssuanceDetails {
        asset_id: AssetId::from_entropy(entropy),
        inflation_asset_id: AssetId::reissuance_token_from_entropy(entropy, false),
        asset_entropy: entropy,
    })
}

#[test]
fn issuance_report_matches_liquid_asset_ids() {
    for (txid, vout, contract, asset, _) in ON_CHAIN {
        assert_eq!(report_for(txid, vout, contract).asset_id, asset);
    }
}

#[test]
fn issuance_report_matches_liquid_token_ids() {
    for (txid, vout, contract, _, token) in ON_CHAIN {
        assert_eq!(report_for(txid, vout, contract).inflation_asset_id, token);
    }
}

#[test]
fn reported_entropy_derives_the_asset() {
    for (txid, vout, contract, asset, _) in ON_CHAIN {
        let reported = report_for(txid, vout, contract).asset_entropy;
        let read_back = AssetEntropy::from_str(&reported).expect("a reported entropy");

        assert_eq!(AssetId::from_entropy(read_back).to_string(), asset);
    }
}

#[test]
fn issuance_input_reports_the_liquid_ids() {
    for (txid, vout, contract, asset, token) in ON_CHAIN {
        let builder = SmplxTransactionBuilder::new();
        let report = builder
            .add_issuance_input(
                txid.to_string(),
                vout,
                spent_output(),
                1_000,
                1,
                Some(contract.to_string()),
                None,
                None,
            )
            .expect("an issuance");

        assert_eq!(report.asset_id, asset);
        assert_eq!(report.inflation_asset_id, token);
    }
}

#[test]
fn empty_issuance_is_rejected() {
    let builder = SmplxTransactionBuilder::new();

    assert!(
        builder
            .add_issuance_input(txid0(), 0, spent_output(), 0, 0, None, None, None)
            .is_err()
    );
}

#[test]
fn missing_issuer_contract_is_all_zeroes() {
    let empty = [0_u8; 32];

    assert_eq!(issuer_contract(None), Ok(empty));
    assert_eq!(issuer_contract(Some("")), Ok(empty));
    assert_eq!(issuer_contract(Some("   ")), Ok(empty));
    assert_eq!(issuer_contract(Some(&"0".repeat(64))), Ok(empty));
}

#[test]
fn issuer_contract_keeps_its_display_byte_order() {
    let written = "ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2";
    let read = issuer_contract(Some(written)).expect("a written id");

    assert_eq!(read[0], 0xd2);
    assert_eq!(read[31], 0xce);
    assert_eq!(ContractHash::from_byte_array(read).to_string(), written);
}

#[test]
fn malformed_issuer_contract_is_rejected() {
    assert!(issuer_contract(Some("not hex at all")).is_err());
    assert!(issuer_contract(Some("00ff")).is_err());
}

const SECRETS: &str = r#"{
    "value": 100000,
    "asset": "144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49",
    "assetBlindingFactor": "0000000000000000000000000000000000000000000000000000000000000001",
    "valueBlindingFactor": "0000000000000000000000000000000000000000000000000000000000000002"
}"#;

#[test]
fn blinding_secrets_are_parsed() {
    let secrets = blinding_secrets(SECRETS).expect("valid blinding secrets");

    assert_eq!(secrets.value, 100_000);
    assert_eq!(
        secrets.asset.to_string(),
        "144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49"
    );
}

#[test]
fn blinding_secrets_without_a_field_are_rejected() {
    for missing in ["value", "asset", "assetBlindingFactor", "valueBlindingFactor"] {
        let without = SECRETS.replace(missing, "somethingElse");

        assert!(
            blinding_secrets(&without).is_err(),
            "secrets without {missing} are rejected"
        );
    }
}

#[test]
fn malformed_blinding_secrets_are_rejected() {
    assert!(blinding_secrets("not json").is_err());
    assert!(blinding_secrets("{}").is_err());
}

#[test]
fn decimal_string_value_is_parsed_exactly() {
    for (written, exact) in [
        ("0", 0),
        ("9007199254740993", 9_007_199_254_740_993),
        ("288230376151711744", 1_u64 << 58),
        ("18446744073709551615", u64::MAX),
    ] {
        let secrets = blinding_secrets(&SECRETS.replace("100000", &format!("\"{written}\"")))
            .expect("a value written as a string");

        assert_eq!(secrets.value, exact, "{written}");
    }
}

#[test]
fn json_number_above_safe_integer_is_rejected() {
    let safe = serde_json::json!(9_007_199_254_740_991_u64);
    let unsafe_number = serde_json::from_str::<serde_json::Value>("288230376151711740")
        .expect("the decimal digits emitted by JSON.stringify(2 ** 58)");

    assert_eq!(exact_amount(&safe), Ok(9_007_199_254_740_991));
    assert!(exact_amount(&unsafe_number).is_err());
    assert_eq!(
        exact_amount(&serde_json::json!("288230376151711744")),
        Ok(1_u64 << 58)
    );
}

#[test]
fn non_decimal_amount_is_rejected() {
    for written in [
        serde_json::json!(""),
        serde_json::json!("+1"),
        serde_json::json!("01"),
        serde_json::json!("1.0"),
        serde_json::json!("18446744073709551616"),
        serde_json::json!(-1),
        serde_json::json!(1.5),
    ] {
        assert!(exact_amount(&written).is_err(), "{written}");
    }
}

const TOKEN_BLINDER: &str = "0000000000000000000000000000000000000000000000000000000000000001";
const VALUE_BLINDER: &str = "0000000000000000000000000000000000000000000000000000000000000003";

/// The entropy of the first chain vector, in the format `SmplxIssuanceDetails` uses.
fn first_entropy() -> String {
    let (txid, vout, contract, _, _) = ON_CHAIN[0];

    report_for(txid, vout, contract).asset_entropy
}

fn token_of(entropy: &str, confidential_issuance: bool) -> AssetId {
    AssetId::reissuance_token_from_entropy(
        AssetEntropy::from_str(entropy).expect("an entropy"),
        confidential_issuance,
    )
}

fn blinder(written: &str) -> AssetBlindingFactor {
    AssetBlindingFactor::from_str(written).expect("a blinder")
}

/// An input spending one unit of `asset`, blinded with `committed_bf` or left explicit, with
/// `claimed_bf` as its secrets.
fn holding(asset: AssetId, committed_bf: Option<AssetBlindingFactor>, claimed_bf: AssetBlindingFactor) -> PartialInput {
    let value_bf = ValueBlindingFactor::from_str(VALUE_BLINDER).expect("a blinder");

    let txout = match committed_bf {
        Some(asset_bf) => TxOut {
            asset: Asset::new_confidential(SECP256K1, asset, asset_bf),
            value: Value::new_confidential_from_assetid(SECP256K1, 1, asset, value_bf, asset_bf),
            ..TxOut::default()
        },
        None => TxOut {
            asset: Asset::Explicit(asset),
            value: Value::Explicit(1),
            ..TxOut::default()
        },
    };

    PartialInput::new(UTXO {
        outpoint: OutPoint {
            txid: Txid::from_str(ON_CHAIN[0].0).expect("a chain vector's txid"),
            vout: 0,
        },
        txout,
        secrets: Some(TxOutSecrets::new(asset, claimed_bf, 1, value_bf)),
    })
}

#[test]
fn reissuance_mints_the_original_asset() {
    assert_reissues_the_original_asset(|builder, spent, entropy, secrets| {
        builder.add_reissuance_input(txid0(), 0, spent, 5_000, entropy, secrets, None)
    });
}

#[test]
fn program_reissuance_mints_the_original_asset() {
    assert_reissues_the_original_asset(|builder, spent, entropy, secrets| {
        builder.add_program_reissuance_input(
            txid0(),
            0,
            spent,
            TRIVIAL.to_string(),
            None,
            None,
            None,
            5_000,
            entropy,
            secrets,
            None,
            None,
            None,
        )
    });
}

#[test]
fn reissuance_of_an_explicit_token_is_rejected() {
    let entropy = first_entropy();
    let token = token_of(&entropy, false);
    let zero = AssetBlindingFactor::zero();
    let spent = holding(token, None, zero);
    let secrets = serde_json::json!({
        "asset": token.to_string(),
        "assetBlindingFactor": zero.to_string(),
        "value": "1",
        "valueBlindingFactor": VALUE_BLINDER,
    });

    let refused = SmplxTransactionBuilder::new()
        .add_reissuance_input(
            txid0(),
            0,
            hex::encode(simplicityhl::elements::encode::serialize(&spent.witness_utxo)),
            5_000,
            entropy,
            secrets.to_string(),
            None,
        )
        .expect_err("an explicit token");

    assert!(refused.to_string().contains("blinding factor is zero"), "{refused}");
}

/// Asserts that `add` reissues 5000 units of the first chain vector's asset from a blinded
/// token, given the encoded spent output, the entropy and the token's secrets.
fn assert_reissues_the_original_asset(
    add: impl FnOnce(&SmplxTransactionBuilder, String, String, String) -> Result<SmplxIssuanceDetails, SmplxError>,
) {
    let entropy = first_entropy();
    let token = token_of(&entropy, false);
    let spent = holding(token, Some(blinder(TOKEN_BLINDER)), blinder(TOKEN_BLINDER));
    let secrets = serde_json::json!({
        "asset": token.to_string(),
        "assetBlindingFactor": TOKEN_BLINDER,
        "value": "1",
        "valueBlindingFactor": VALUE_BLINDER,
    });

    let builder = SmplxTransactionBuilder::new();
    let report = add(
        &builder,
        hex::encode(simplicityhl::elements::encode::serialize(&spent.witness_utxo)),
        entropy.clone(),
        secrets.to_string(),
    )
    .expect("a confidential token and its opening");

    assert_eq!(report.asset_id, ON_CHAIN[0].3);
    assert_eq!(report.inflation_asset_id, ON_CHAIN[0].4);
    assert_eq!(report.asset_entropy, entropy);

    // Read the issuance back the way Elements does. A null blinding nonce would make
    // this a new issuance of another asset.
    let (pst, _) = builder.snapshot().extract_pst().unwrap();
    let input = &pst.inputs()[0];
    let (asset, minted_token) = input.issuance_ids();

    assert_eq!(
        input.issuance_blinding_nonce,
        Some(AssetBlindingNonce::from_blinding_factor(blinder(TOKEN_BLINDER)))
    );
    assert_eq!(asset.to_string(), ON_CHAIN[0].3);
    assert_eq!(minted_token.to_string(), ON_CHAIN[0].4);
    assert_eq!(input.issuance_value_amount, Some(5_000));
    assert_eq!(input.issuance_inflation_keys, None);
}

#[test]
fn relative_path_is_parsed() {
    assert_eq!(relative_path("0/7").expect("a path").to_string(), "0/7");
    for path in ["not a path", "", "m", "m/7", "7", "0/7h", "m/84h/1h/0h/0/7"] {
        assert!(relative_path(path).is_err(), "{path}");
    }
}

fn spent_output() -> String {
    hex::encode(simplicityhl::elements::encode::serialize(&TxOut::default()))
}

fn path_of(builder: &SmplxTransactionBuilder, index: usize) -> Option<String> {
    builder.snapshot().inputs()[index]
        .partial_input
        .derivation_path
        .as_ref()
        .map(ToString::to_string)
}

#[test]
fn program_input_keeps_its_derivation_path() {
    let builder = SmplxTransactionBuilder::new();

    let added = builder.add_program_input(
        txid0(),
        0,
        spent_output(),
        TRIVIAL.to_string(),
        None,
        None,
        Some("SIGNATURE".to_string()),
        None,
        None,
        None,
        Some("0/7".to_string()),
    );

    assert!(added.is_ok());
    assert_eq!(path_of(&builder, 0).as_deref(), Some("0/7"));
}

#[test]
fn program_input_without_path_uses_the_default_key() {
    let builder = SmplxTransactionBuilder::new();

    let added = builder.add_program_input(
        txid0(),
        0,
        spent_output(),
        TRIVIAL.to_string(),
        None,
        None,
        Some("SIGNATURE".to_string()),
        None,
        None,
        None,
        None,
    );

    assert!(added.is_ok());
    assert_eq!(path_of(&builder, 0), None);
}

#[test]
fn program_issuance_input_keeps_its_derivation_path() {
    let builder = SmplxTransactionBuilder::new();

    let added = builder.add_program_issuance_input(
        txid0(),
        0,
        spent_output(),
        TRIVIAL.to_string(),
        None,
        None,
        Some("SIGNATURE".to_string()),
        1_000,
        0,
        None,
        None,
        None,
        None,
        Some("0/7".to_string()),
    );

    assert!(added.is_ok());
    assert_eq!(path_of(&builder, 0).as_deref(), Some("0/7"));
}

#[test]
fn program_inputs_take_blinding_secrets() {
    let asset = SimplicityNetwork::LiquidTestnet.policy_asset();
    let spent = holding(asset, Some(blinder(TOKEN_BLINDER)), blinder(TOKEN_BLINDER));
    let tx_out_hex = hex::encode(simplicityhl::elements::encode::serialize(&spent.witness_utxo));
    let secrets = serde_json::json!({
        "asset": asset.to_string(),
        "assetBlindingFactor": TOKEN_BLINDER,
        "value": "1",
        "valueBlindingFactor": VALUE_BLINDER,
    })
    .to_string();

    let builder = SmplxTransactionBuilder::new();

    builder
        .add_program_input(
            txid0(),
            0,
            tx_out_hex.clone(),
            TRIVIAL.to_string(),
            None,
            None,
            None,
            Some(secrets.clone()),
            None,
            None,
            None,
        )
        .unwrap();
    builder
        .add_program_issuance_input(
            txid0(),
            1,
            tx_out_hex,
            TRIVIAL.to_string(),
            None,
            None,
            None,
            1_000,
            0,
            None,
            Some(secrets),
            None,
            None,
            None,
        )
        .unwrap();

    // The secrets make the asset and amount of the confidential spent output known
    for input in builder.snapshot().inputs() {
        assert_eq!(input.partial_input.asset_and_amount(), Some((asset, 1)));
    }
}

#[test]
fn native_input_keeps_its_derivation_path() {
    let builder = SmplxTransactionBuilder::new();

    let added = builder.add_input(txid0(), 0, spent_output(), None, Some("0/7".to_string()));

    assert!(added.is_ok());
    assert_eq!(path_of(&builder, 0).as_deref(), Some("0/7"));
}

/// The cold branch reads witness `A`, the hot branch witness `B`.
const COLD_OR_HOT: &str = r"
    fn main() {
        match witness::PATH {
            Left(cold: ()) => assert!(jet::eq_32(witness::A, 0)),
            Right(hot: ()) => assert!(jet::eq_32(witness::B, 0)),
        }
    }
";

#[test]
fn unused_witness_lets_the_other_branch_be_spent() {
    let network = || "liquidtestnet".to_string();
    let policy = SimplicityNetwork::LiquidTestnet.policy_asset();
    let program = SmplxProgram::new(COLD_OR_HOT.to_string(), None, None, None).unwrap();
    let script_hex = block_on(program.script_pubkey(network())).unwrap();
    let spent = TxOut {
        asset: Asset::Explicit(policy),
        value: Value::Explicit(50_000),
        script_pubkey: Script::from(hex::decode(&script_hex).unwrap()),
        ..TxOut::default()
    };
    let cold = r#"{"PATH": {"value": "Left(())", "type": "Either<(), ()>"}, "A": {"value": "0", "type": "u32"}}"#;

    let builder = Arc::new(SmplxTransactionBuilder::new());

    builder
        .add_program_input(
            txid0(),
            0,
            hex::encode(simplicityhl::elements::encode::serialize(&spent)),
            COLD_OR_HOT.to_string(),
            None,
            Some(cold.to_string()),
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
    builder
        .add_output(script_hex, 49_000, policy.to_string(), None, None, None)
        .unwrap();

    // Without a value for `B`, the program cannot be satisfied.
    assert!(block_on(smplx_estimate_strict_fee(Arc::clone(&builder), network(), 1000.0)).is_err());

    block_on(builder.set_unused_witnesses(0, vec!["B".to_string()])).unwrap();

    assert!(block_on(smplx_estimate_strict_fee(builder, network(), 1000.0)).is_ok());
}

#[test]
fn unused_witness_on_a_native_input_is_rejected() {
    let builder = SmplxTransactionBuilder::new();

    builder.add_input(txid0(), 0, spent_output(), None, None).unwrap();

    assert!(block_on(builder.set_unused_witnesses(0, vec!["B".to_string()])).is_err());
}

#[test]
fn removing_shifts_the_later_inputs_and_outputs_down() {
    let builder = SmplxTransactionBuilder::new();
    let policy = SimplicityNetwork::LiquidTestnet.policy_asset().to_string();

    builder.add_input(txid0(), 0, spent_output(), None, None).unwrap();
    builder.add_input(txid0(), 1, spent_output(), None, None).unwrap();
    builder
        .add_output(String::new(), 1_000, policy.clone(), None, None, None)
        .unwrap();
    builder
        .add_output(String::new(), 2_000, policy, None, None, None)
        .unwrap();

    builder.remove_input(0).unwrap();
    builder.remove_output(0).unwrap();

    assert_eq!(builder.input_count(), 1);
    assert_eq!(builder.snapshot().inputs()[0].partial_input.outpoint.vout, 1);
    assert_eq!(builder.output_count(), 1);
    assert_eq!(builder.snapshot().outputs()[0].amount, 2_000);
    assert!(builder.remove_input(5).is_err());
}

#[test]
fn input_locktime_overrides_the_transaction_locktime() {
    let builder = SmplxTransactionBuilder::new();

    builder.add_input(txid0(), 0, spent_output(), None, None).unwrap();
    builder.add_input(txid0(), 1, spent_output(), None, None).unwrap();
    builder.set_locktime_height(100).unwrap();
    builder.set_input_locktime_height(0, 200).unwrap();

    let transaction = builder.snapshot();
    let locktime_of = |index: usize| transaction.inputs()[index].partial_input.locktime;

    assert_eq!(locktime_of(0), Some(LockTime::from_height(200).unwrap()));
    assert_eq!(locktime_of(1), None);
    assert_eq!(transaction.sequence(), Sequence::ENABLE_LOCKTIME_NO_RBF);
}

#[test]
fn locktime_of_the_wrong_kind_is_an_error_not_a_panic() {
    let builder = SmplxTransactionBuilder::new();

    assert!(builder.set_locktime_height(500_000_000).is_err());
    assert!(builder.set_locktime_time(100).is_err());
}

#[test]
fn input_sequence_overrides_the_transaction_sequence() {
    let builder = SmplxTransactionBuilder::new();

    builder.add_input(txid0(), 0, spent_output(), None, None).unwrap();
    builder.add_input(txid0(), 1, spent_output(), None, None).unwrap();
    builder.set_sequence(1);
    builder.set_input_sequence(0, 25_920).unwrap();

    let transaction = builder.snapshot();
    let sequence_of = |index: usize| transaction.inputs()[index].partial_input.sequence;

    assert_eq!(sequence_of(0), Some(Sequence::from_consensus(25_920)));
    assert_eq!(sequence_of(1), None);
    assert_eq!(transaction.sequence(), Sequence::from_consensus(1));
}
