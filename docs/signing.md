# Ravencache self-signing

Heimdall can use a self-signed Authenticode certificate with subject
`CN=Ravencache`. This is a claimed publisher label and a cryptographic key identity,
not verification of that identity by Microsoft or a public certificate authority.
Windows does not trust it by default; SmartScreen or local policy can still block
the download. No Root/TrustedPublisher certificates or Windows security settings
are changed by these scripts.

Run `scripts/Sign-HeimdallInstaller.ps1 -ReleaseDirectory <candidate-directory>`
on the signing Windows account. It creates/reuses a dedicated non-exportable RSA
code-signing key in CurrentUser\My and writes a **separate** `-self-signed.exe`,
the public `.cer` and SIGNING.json. It keeps the original installer unchanged.
Only the outer installer is signed; this is not an end-to-end signed payload or
signed uninstaller. Existing Windows EXEs/DLLs retain their existing signatures.

Keep access to the signing Windows profile secure and plan for key continuity
before reinstalling Windows: this non-exportable key is not backed up as a PFX.
Losing it means a new signing key and a new fingerprint for future releases.
No trusted timestamp is applied by this workflow, so the certificate expiration
must remain visible rather than promising indefinite signature validity.

After finalizing downloads, regenerate SHA256SUMS.txt and run
`scripts/Sign-HeimdallChecksums.ps1 -ReleaseDirectory <candidate-directory>`.
It writes a detached CMS SHA-256 signature, `SHA256SUMS.txt.p7s`. A verifier must
check the manifest against a certificate fingerprint obtained through an already
trusted channel, and then check each file hash. Bundling a certificate with a file
does not itself prove publisher identity: an attacker could replace both.

Use PowerShell 7.5 or later to run `scripts/Test-HeimdallSignature.ps1` with the
release directory and an independently obtained `-ExpectedCertificateSha256`.
It verifies the detached signature and every listed file hash without installing
certificate trust. The initial Ravencache public certificate SHA-256 fingerprint is:

```text
72D72DFB65FB9146160A3F334E36D64A9A3AAEA17834CA8307F287A2FF73568B
```

The public code certificate contains no private key. It is separate from the
tablet's HTTPS CA. It does not need to be installed as a trusted root to inspect
the key, verify the detached signature cryptographically or compare hashes.

Microsoft references:
- https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options
- https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.security/set-authenticodesignature
