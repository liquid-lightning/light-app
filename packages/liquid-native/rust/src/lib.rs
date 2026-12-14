//! LWK, Simplex and the ember Lightning client for the Lightspear app,
//! exported through UniFFI and loaded by the ubrn `jsi2` player.

uniffi::setup_scaffolding!();

mod lightning;
mod lwk;
mod runtime;
mod smplx;
