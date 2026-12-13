//! LWK and Simplex for the Lightspear app, exported through UniFFI and loaded
//! by the ubrn `jsi2` player.

uniffi::setup_scaffolding!();

mod lwk;
mod runtime;
mod smplx;
