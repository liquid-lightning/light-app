use std::mem;
use std::str::FromStr;
use std::sync::Arc;

use bip39::Mnemonic;
use ember_client::EmberClient;
use ember_client::auth::AuthKey;
use zeroize::Zeroizing;

use super::endpoint::{DeviceIdentity, EmberEndpoint, NodeAttachment};
use super::error::EmberError;
use super::node::EmberNode;
use wallet_native_runtime as runtime;

/// A parsed node mnemonic: its canonical text (what ember receives, and
/// derives the node's CLN keys from) and the auth key of its seed.
///
/// The copies held here are wiped when dropped; the text handed to
/// ember-client (`take_mnemonic`) and its request buffers are not.
struct NodeKey {
    mnemonic: Zeroizing<String>,
    auth_key: AuthKey,
}

impl NodeKey {
    /// Moves the mnemonic text out, so no second copy is made for the call.
    fn take_mnemonic(&mut self) -> String {
        mem::take(&mut *self.mnemonic)
    }
}

/// The auth key is derived from the full 64-byte BIP39 seed of the node
/// mnemonic, with an empty passphrase. A different seed derivation would give
/// a different key, which can never `Recover` the node again.
fn node_key(node_mnemonic: &str) -> Result<NodeKey, EmberError> {
    let mnemonic = Mnemonic::from_str(node_mnemonic)
        .map_err(|e| EmberError::InvalidMnemonic { msg: e.to_string() })?;
    let seed = Zeroizing::new(mnemonic.to_seed_normalized(""));
    let auth_key = AuthKey::from_seed(&seed[..])?;
    Ok(NodeKey {
        mnemonic: Zeroizing::new(mnemonic.to_string()),
        auth_key,
    })
}

/// The ember auth id (compressed secp256k1 public key, 33 bytes) of a node
/// mnemonic.
#[uniffi::export]
pub fn ember_auth_node_id(node_mnemonic: String) -> Result<Vec<u8>, EmberError> {
    let node_mnemonic = Zeroizing::new(node_mnemonic);
    Ok(node_key(&node_mnemonic)?.auth_key.node_id().to_vec())
}

/// Attaches this device to the node registered for `node_mnemonic`:
/// `GetChallenge`, then `Recover` with a fresh device key. Fails with
/// `NotFound` when no node is registered for it.
#[uniffi::export]
pub async fn ember_recover(
    endpoint: EmberEndpoint,
    node_mnemonic: String,
) -> Result<NodeAttachment, EmberError> {
    let node_mnemonic = Zeroizing::new(node_mnemonic);
    let mut key = runtime::blocking(move || node_key(&node_mnemonic)).await?;
    runtime::spawn(async move {
        let client = EmberClient::connect(endpoint.url.clone(), endpoint.app_identity()).await?;
        let mnemonic = key.take_mnemonic();
        let outcome = client
            .scheduler()
            .recover(&key.auth_key, mnemonic, endpoint.ca_pem)
            .await?;
        Ok::<_, EmberError>(NodeAttachment {
            node_id: outcome.node_id,
            device: DeviceIdentity::from_client(outcome.device_identity)?,
        })
    })
    .await
}

/// Registers a new node for `node_mnemonic`: `GetChallenge`, then `Register`
/// with a fresh device key. `network` is sent as is; an empty string lets
/// the deployment use its own network.
#[uniffi::export]
pub async fn ember_register(
    endpoint: EmberEndpoint,
    node_mnemonic: String,
    network: String,
) -> Result<NodeAttachment, EmberError> {
    let node_mnemonic = Zeroizing::new(node_mnemonic);
    let mut key = runtime::blocking(move || node_key(&node_mnemonic)).await?;
    runtime::spawn(async move {
        let client = EmberClient::connect(endpoint.url.clone(), endpoint.app_identity()).await?;
        let mnemonic = key.take_mnemonic();
        let outcome = client
            .scheduler()
            .register(&key.auth_key, network, mnemonic, "", endpoint.ca_pem)
            .await?;
        Ok::<_, EmberError>(NodeAttachment {
            node_id: outcome.node_id,
            device: DeviceIdentity::from_client(outcome.device_identity)?,
        })
    })
    .await
}

/// Connects to ember with a device identity. The connection is shared by
/// every call on the returned node; drop the node to close it.
#[uniffi::export]
pub async fn ember_connect(
    url: String,
    device: DeviceIdentity,
) -> Result<Arc<EmberNode>, EmberError> {
    let identity = device.to_client();
    let client = runtime::spawn(async move { EmberClient::connect(url, identity).await }).await?;
    Ok(Arc::new(EmberNode::new(client)))
}

#[cfg(test)]
mod tests {
    use super::*;

    const NODE_MNEMONIC: &str = "abandon abandon abandon abandon abandon abandon abandon abandon \
        abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon \
        abandon abandon abandon abandon art";

    #[test]
    fn derives_the_auth_id_from_the_full_64_byte_seed() {
        // HKDF-SHA256(ikm = 64-byte BIP39 seed, empty passphrase,
        // info = "ember-client/auth-identity/v1") as the secp256k1 secret.
        assert_eq!(
            hex::encode(ember_auth_node_id(NODE_MNEMONIC.to_string()).unwrap()),
            "02fd7690348393bfa30d6c9e838e48a51e1b3825a284a5f7b94de085248f70ba38"
        );
    }

    #[test]
    fn does_not_use_the_first_32_seed_bytes() {
        // `ember-client/examples/basic.rs` derives from `seed[..32]`.
        let seed = Mnemonic::from_str(NODE_MNEMONIC)
            .unwrap()
            .to_seed_normalized("");
        let from_prefix = AuthKey::from_seed(&seed[..32]).unwrap().node_id();
        let from_full = AuthKey::from_seed(&seed).unwrap().node_id();
        assert_ne!(from_prefix, from_full);
        assert_eq!(
            ember_auth_node_id(NODE_MNEMONIC.to_string()).unwrap(),
            from_full.to_vec()
        );
    }

    #[test]
    fn sends_the_canonical_mnemonic_text() {
        let spaced = NODE_MNEMONIC.replace(' ', "  ");
        let mut key = node_key(&format!(" {spaced} ")).unwrap();
        assert_eq!(key.take_mnemonic(), NODE_MNEMONIC);
        assert!(key.mnemonic.is_empty());
    }

    #[test]
    fn rejects_an_invalid_mnemonic() {
        assert!(matches!(
            ember_auth_node_id("abandon abandon".to_string()),
            Err(EmberError::InvalidMnemonic { .. })
        ));
    }
}
