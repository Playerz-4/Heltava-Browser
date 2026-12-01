# Windows code signing (why unsigned builds get blocked, and the fix)

## Root cause (researched 2026-12)
"Windows cannot access the specified device, path, or file" on launch is a
pre-launch refusal by a security layer — Microsoft's support article lists
permissions, blocked (Mark-of-the-Web) files, and antivirus as causes.
Windows 11 Smart App Control in enforcement mode "blocks unknown, unsigned
code by default"; an app runs only if Microsoft's intelligence predicts it
safe **or it is signed with a certificate from a CA in the Trusted Root
Program**, and there is **no per-app exception** (Microsoft Learn, Smart App
Control overview). Defender ASR rules on managed devices likewise block
executables that fail prevalence/trust criteria. Conclusion: MinGW-vs-MSVC
changes nothing — **only a trusted Authenticode signature fixes this class
of block for every user.** Until then, releases are honestly unsigned.

## The fix wired into CI
`.github/workflows/windows-exe.yml` (MSVC job) contains a SignPath step,
gated on `vars.SIGNPATH_ORGANIZATION_ID`. SignPath Foundation provides free
Authenticode signing for qualifying open-source projects; keys stay in
SignPath's HSM; releases still build reproducibly in this repo's CI.

To activate (repo owner):
1. Apply at https://signpath.org/apply (public repo, OSI licence, active).
2. In SignPath: create project + `release-signing` policy + a `default`
   artifact configuration for PE files (SHA-256 Authenticode).
3. GitHub repo: secret `SIGNPATH_API_TOKEN`; variables
   `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`,
   `SIGNPATH_SIGNING_POLICY_SLUG`. Tag a release — the exe is signed
   before hashing/publishing, and `Get-AuthenticodeSignature` shows it.
4. Once live, add SignPath's required attribution + code-signing policy
   to the README.
Alternatives: an OV/EV certificate (~paid, USB/HSM token or cloud) or
Azure Trusted Signing (~$10/mo, Microsoft-managed) with the same CI shape.

## User-side workarounds until signing lands
See `app/windows/TROUBLESHOOT.txt` (ships in heltava-win64.zip): unblock
the zip before extracting, allow in Protection history, the
heltava-test.exe split test, Smart App Control note, and event-log IDs
(CodeIntegrity 3077, Defender 1116/1121, AppLocker 8003/8004).
