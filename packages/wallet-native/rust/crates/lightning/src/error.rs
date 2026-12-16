use tonic::{Code, Status};

/// Errors returned by the Lightning part of the library.
///
/// gRPC failures keep their status code as the variant, so callers branch on
/// the variant and never on `msg`, which is diagnostic text from ember or CLN.
#[derive(uniffi::Error, thiserror::Error, Debug, PartialEq, Eq)]
pub enum EmberError {
    /// No such node (for example `Recover` for a key that never registered).
    #[error("{msg}")]
    NotFound { msg: String },

    /// The request was rejected as malformed, by ember or by this library.
    #[error("{msg}")]
    InvalidArgument { msg: String },

    /// The device identity is valid but not allowed to make this call.
    #[error("{msg}")]
    PermissionDenied { msg: String },

    /// The device identity was not accepted.
    #[error("{msg}")]
    Unauthenticated { msg: String },

    /// A server limit was reached (for example ember's node limit).
    #[error("{msg}")]
    ResourceExhausted { msg: String },

    /// The node is not in a state that allows the call.
    #[error("{msg}")]
    FailedPrecondition { msg: String },

    /// The server or the node is not reachable right now.
    #[error("{msg}")]
    Unavailable { msg: String },

    /// The call did not finish in time.
    #[error("{msg}")]
    DeadlineExceeded { msg: String },

    /// The server or the node failed while handling the call. CLN RPC
    /// failures (for example a failed payment) usually arrive here.
    #[error("{msg}")]
    Internal { msg: String },

    /// Any other gRPC status; `code` is its numeric gRPC code.
    #[error("{msg}")]
    Other { code: i32, msg: String },

    /// The connection could not be established (refused, DNS, TLS).
    #[error("{msg}")]
    Transport { msg: String },

    /// The endpoint URL is not a valid URI.
    #[error("{msg}")]
    InvalidUri { msg: String },

    /// The node mnemonic is not a valid BIP39 phrase.
    #[error("{msg}")]
    InvalidMnemonic { msg: String },

    /// A certificate or key could not be read or generated.
    #[error("{msg}")]
    InvalidCertificate { msg: String },
}

impl EmberError {
    pub(super) fn invalid_argument(msg: impl Into<String>) -> Self {
        Self::InvalidArgument { msg: msg.into() }
    }
}

impl From<Status> for EmberError {
    fn from(status: Status) -> Self {
        let msg = status.message().to_string();
        match status.code() {
            Code::NotFound => Self::NotFound { msg },
            Code::InvalidArgument => Self::InvalidArgument { msg },
            Code::PermissionDenied => Self::PermissionDenied { msg },
            Code::Unauthenticated => Self::Unauthenticated { msg },
            Code::ResourceExhausted => Self::ResourceExhausted { msg },
            Code::FailedPrecondition => Self::FailedPrecondition { msg },
            Code::Unavailable => Self::Unavailable { msg },
            Code::DeadlineExceeded => Self::DeadlineExceeded { msg },
            Code::Internal => Self::Internal { msg },
            code => Self::Other {
                code: code.into(),
                msg,
            },
        }
    }
}

impl From<ember_client::Error> for EmberError {
    fn from(error: ember_client::Error) -> Self {
        use ember_client::Error;
        match error {
            Error::Status(status) => status.into(),
            Error::Transport(_) => Self::Transport {
                msg: error.to_string(),
            },
            Error::InvalidUri { .. } => Self::InvalidUri {
                msg: error.to_string(),
            },
            Error::Cert(_) | Error::InvalidCredentials(_) => Self::InvalidCertificate {
                msg: error.to_string(),
            },
            // The auth key is derived from a validated seed, so a secp256k1
            // failure means the server sent a challenge that is not 32 bytes.
            Error::Auth(_) => Self::Internal {
                msg: error.to_string(),
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_grpc_codes_to_variants() {
        let cases = [
            (Code::NotFound, EmberError::NotFound { msg: "m".into() }),
            (
                Code::InvalidArgument,
                EmberError::InvalidArgument { msg: "m".into() },
            ),
            (
                Code::PermissionDenied,
                EmberError::PermissionDenied { msg: "m".into() },
            ),
            (
                Code::Unauthenticated,
                EmberError::Unauthenticated { msg: "m".into() },
            ),
            (
                Code::ResourceExhausted,
                EmberError::ResourceExhausted { msg: "m".into() },
            ),
            (
                Code::FailedPrecondition,
                EmberError::FailedPrecondition { msg: "m".into() },
            ),
            (
                Code::Unavailable,
                EmberError::Unavailable { msg: "m".into() },
            ),
            (
                Code::DeadlineExceeded,
                EmberError::DeadlineExceeded { msg: "m".into() },
            ),
            (Code::Internal, EmberError::Internal { msg: "m".into() }),
            (
                Code::Aborted,
                EmberError::Other {
                    code: 10,
                    msg: "m".into(),
                },
            ),
            (
                Code::Unknown,
                EmberError::Other {
                    code: 2,
                    msg: "m".into(),
                },
            ),
        ];
        for (code, expected) in cases {
            assert_eq!(EmberError::from(Status::new(code, "m")), expected);
        }
    }

    #[test]
    fn maps_client_status_through_its_code() {
        let error = ember_client::Error::Status(Status::not_found("no such node"));
        assert_eq!(
            EmberError::from(error),
            EmberError::NotFound {
                msg: "no such node".into()
            }
        );
    }
}
