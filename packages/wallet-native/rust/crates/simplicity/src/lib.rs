// Adapted from Simplex's smplx-wasm crate (MIT).
//! UniFFI surface of the Simplex SDK (`smplx-sdk`): `SimplicityHL` programs,
//! transaction assembly, fee estimation and signing.
//!
//! Every exported item is prefixed with `Smplx`: the package index (and a
//! Swift module) flattens the names of every crate in the library together,
//! beside the LWK ones.

uniffi::setup_scaffolding!("simplicity");

mod issuance_details;
mod network;
mod program;
mod signed_transaction;
mod signer;
mod transaction_builder;

/// The manifest of the vendored `smplx-sdk`, read for its version.
const SDK_MANIFEST: &str = include_str!("../../../../vendor/smplx/crates/sdk/Cargo.toml");

/// An error raised by the Simplex module. `msg` explains what was refused and why.
#[derive(Debug, thiserror::Error, uniffi::Error)]
pub enum SmplxError {
    /// The input was invalid, or the SDK refused the operation.
    #[error("{msg}")]
    Generic {
        /// What went wrong.
        msg: String,
    },
}

impl SmplxError {
    pub(crate) fn new(msg: impl Into<String>) -> Self {
        Self::Generic { msg: msg.into() }
    }
}

/// The version of the Simplex SDK compiled into this library.
#[uniffi::export]
#[must_use]
pub fn smplx_sdk_version() -> String {
    SDK_MANIFEST
        .lines()
        .find_map(|line| line.strip_prefix("version = \"")?.strip_suffix('"'))
        .expect("the vendored smplx-sdk manifest declares its package version")
        .to_string()
}

/// Runs a UniFFI future to completion on the test thread.
#[cfg(test)]
fn block_on<F: Future>(future: F) -> F::Output {
    tokio::runtime::Builder::new_current_thread()
        .build()
        .expect("a test runtime starts")
        .block_on(future)
}

#[cfg(test)]
mod tests {
    use super::smplx_sdk_version;

    #[test]
    fn sdk_version_is_the_vendored_release() {
        assert_eq!(smplx_sdk_version(), "0.3.1");
    }
}
