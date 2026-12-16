//! The wallet native library's one Tokio runtime, shared by every UniFFI crate
//! linked into it. It has no UniFFI surface.
//!
//! Async exports hand their work to it, so whichever thread polls a UniFFI
//! future (the JS thread, or ubrn's shared `ubrn-player` thread) only waits on a
//! join handle and is never held by network I/O or CPU-heavy work.

use std::panic::resume_unwind;
use std::sync::LazyLock;

use tokio::runtime::{Builder, Runtime};
use tokio::task::JoinError;

static RUNTIME: LazyLock<Runtime> = LazyLock::new(|| {
    Builder::new_multi_thread()
        .enable_all()
        .thread_name("wallet-native")
        .build()
        .expect("the Tokio runtime must start")
});

/// Tasks are never aborted, so a join error is a panic in the task: re-raise it
/// on the awaiting side, where UniFFI reports it to the caller.
fn joined<T>(result: Result<T, JoinError>) -> T {
    match result {
        Ok(value) => value,
        Err(error) => resume_unwind(error.into_panic()),
    }
}

/// Runs blocking work (signing, blinding, compilation) on the runtime's
/// blocking pool.
pub async fn blocking<T, F>(work: F) -> T
where
    F: FnOnce() -> T + Send + 'static,
    T: Send + 'static,
{
    joined(RUNTIME.spawn_blocking(work).await)
}

/// Runs a future (network I/O) on the runtime.
pub async fn spawn<F>(future: F) -> F::Output
where
    F: Future + Send + 'static,
    F::Output: Send + 'static,
{
    joined(RUNTIME.spawn(future).await)
}
