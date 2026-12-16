//! The Lightning surface: ember-client (`vendor/ember-client`) exported
//! through UniFFI.
//!
//! ember hosts one Core Lightning node per user. `ember_recover` and
//! `ember_register` prove ownership of a node mnemonic and return a device
//! identity; `ember_connect` opens an `EmberNode` with it. The pre-auth app
//! identity and every endpoint are supplied at runtime, never compiled in.
//!
//! Every network call is an `async` export that runs on the shared
//! `wallet_native_runtime`. Nothing is persisted here: the caller stores the
//! device identity.

uniffi::setup_scaffolding!("lightning");

mod endpoint;
mod error;
mod node;
mod records;
mod scheduler;
