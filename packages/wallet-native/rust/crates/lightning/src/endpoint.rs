use ember_client::ClientTlsIdentity;
use x509_parser::pem::parse_x509_pem;

use super::error::EmberError;

/// An ember deployment and the pre-auth app identity used for `Register` and
/// `Recover` against it. Every deployment has its own CA and app certificate.
#[derive(uniffi::Record, Clone)]
pub struct EmberEndpoint {
    /// The gRPC address, for example `https://localhost:50151`.
    pub url: String,
    /// The deployment's CA certificate (PEM), pinned for the server's TLS.
    pub ca_pem: String,
    /// The app certificate (PEM).
    pub app_cert_pem: String,
    /// The app certificate's private key (PEM).
    pub app_key_pem: String,
}

impl EmberEndpoint {
    pub(super) fn app_identity(&self) -> ClientTlsIdentity {
        ClientTlsIdentity {
            cert_pem: self.app_cert_pem.clone(),
            key_pem: self.app_key_pem.clone(),
            ca_cert_pem: self.ca_pem.clone(),
        }
    }
}

/// The device identity ember issued for one node: a CA-signed certificate
/// and the P-256 key generated on this device. The key never leaves the
/// device; the caller stores the whole record encrypted.
#[derive(uniffi::Record, Clone)]
pub struct DeviceIdentity {
    pub cert_pem: String,
    pub key_pem: String,
    /// The deployment's CA certificate (PEM) the identity was issued under.
    pub ca_pem: String,
    /// When the certificate expires (`notAfter`), in Unix seconds.
    pub not_after_unix: u64,
}

impl DeviceIdentity {
    pub(super) fn from_client(identity: ClientTlsIdentity) -> Result<Self, EmberError> {
        let not_after_unix = certificate_not_after(&identity.cert_pem)?;
        Ok(Self {
            cert_pem: identity.cert_pem,
            key_pem: identity.key_pem,
            ca_pem: identity.ca_cert_pem,
            not_after_unix,
        })
    }

    pub(super) fn to_client(&self) -> ClientTlsIdentity {
        ClientTlsIdentity {
            cert_pem: self.cert_pem.clone(),
            key_pem: self.key_pem.clone(),
            ca_cert_pem: self.ca_pem.clone(),
        }
    }
}

/// The result of `ember_register` or `ember_recover`.
#[derive(uniffi::Record)]
pub struct NodeAttachment {
    /// ember's id of the node.
    pub node_id: String,
    pub device: DeviceIdentity,
}

/// The `notAfter` of a PEM certificate, in Unix seconds.
pub(super) fn certificate_not_after(cert_pem: &str) -> Result<u64, EmberError> {
    let invalid = |msg: String| EmberError::InvalidCertificate { msg };
    let (_, pem) = parse_x509_pem(cert_pem.as_bytes()).map_err(|e| invalid(e.to_string()))?;
    let cert = pem.parse_x509().map_err(|e| invalid(e.to_string()))?;
    u64::try_from(cert.validity().not_after.timestamp())
        .map_err(|_| invalid("certificate expires before 1970".to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_not_after_from_a_pem_certificate() {
        // ember-client's dev app certificate: notAfter Feb 18 18:27:57 2029 GMT.
        assert_eq!(
            certificate_not_after(ember_client::DEFAULT_APP_CERT_PEM),
            Ok(1_866_133_677)
        );
    }

    #[test]
    fn rejects_text_that_is_not_a_certificate() {
        assert!(matches!(
            certificate_not_after("not a certificate"),
            Err(EmberError::InvalidCertificate { .. })
        ));
    }

    #[test]
    fn device_identity_round_trips_the_tls_identity() {
        let identity = ClientTlsIdentity {
            cert_pem: ember_client::DEFAULT_APP_CERT_PEM.to_string(),
            key_pem: "key".to_string(),
            ca_cert_pem: "ca".to_string(),
        };
        let device = DeviceIdentity::from_client(identity).unwrap();
        let back = device.to_client();
        assert_eq!(back.cert_pem, ember_client::DEFAULT_APP_CERT_PEM);
        assert_eq!(back.key_pem, "key");
        assert_eq!(back.ca_cert_pem, "ca");
    }
}
