//! The wallet's native library, loaded by the ubrn `jsi2` player.
//!
//! It has no UniFFI surface of its own: it links the UniFFI crates (one
//! namespace each) into one cdylib, so their exported symbols and metadata ship
//! in a single library sharing one Tokio runtime.

pub use wallet_native_bitcoin as bitcoin;
pub use wallet_native_lightning as lightning;
pub use wallet_native_liquid as liquid;
pub use wallet_native_simplicity as simplicity;
