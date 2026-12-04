# Defender flags a new Heltava build — false-positive playbook

## Why it keeps happening to new versions
Defender judges a file it has never seen by (a) static machine-learning
models and (b) **reputation**: how often this exact file (its SHA-256
hash) and this signer have been seen behaving well. Every Heltava
release is a brand-new file signed with a brand-new ephemeral
certificate, so reputation resets to zero each time. On a personal PC
that usually still runs; on a managed (school/work) PC with Defender
PUA protection and cloud protection turned up, "unknown new app" is
often blocked on sight. The file never executed — the verdict is made
before launch.

## The fix that actually clears a file: Microsoft submission
Anyone (the maintainer, or a parent/guardian helping) can submit the
exact `heltava.exe` to Microsoft as an incorrect detection:

1. Download the latest `heltava-win64.zip` from the GitHub release and
   unzip it. The exe's SHA-256 is published as `heltava.exe.sha256` —
   you can verify yours with
   `Get-FileHash .\heltava.exe -Algorithm SHA256`.
2. Go to https://www.microsoft.com/en-us/wdsi/filesubmission
3. Choose **Software developer** → "incorrectly detected as
   malware/malicious" (false positive), upload `heltava.exe`.
   - Company/website: Heltava (open source) —
     https://github.com/Playerz-4/heltava-browser
   - Note: source is public; built and self-signed by GitHub Actions;
     contains no third-party code besides Microsoft's own
     WebView2Loader.dll.
4. Microsoft typically responds within a few days. A cleared verdict
   applies to that file hash, and the analysis improves the models for
   future builds.

## What the detection NAME tells us (Windows Security → Protection history)
- `PUA:...` / `PUAS:...` — reputation/policy class. On school/work PCs
  only IT can allow it; a false-positive submission may still help.
- `...!ml` (e.g. Trojan:Win32/Wacatac...!ml) — ML false positive;
  submission is exactly the cure.
- Anything else — report the exact name in a GitHub issue; it changes
  what we do next.

## Standing measures already in place
- MSVC build (not MinGW) with full version metadata, aligned manifest,
  `/Brepro` deterministic output, timestamped signature.
- Every CI build: Defender scan + automatic sample submission attempt
  (`MpCmdRun -SubmitSamples` with MAPS consent opted in), smoke test.
- 1.5.4+: no statically-linked WebView2 loader inside the exe; the app
  uses Microsoft's own signed `WebView2Loader.dll`.

## The durable fix
A Microsoft-trusted signature (paid Azure Artifact Signing, or
Microsoft Store distribution where Microsoft signs the MSIX — see
`docs/STORE_SUBMISSION.md`). Self-signing, however done, never earns
Defender/SmartScreen trust; do not expect any unsigned/self-signed
redistribution trick to fix managed-PC blocks.
