# SignPath application — copy-paste kit (Route A, CHOSEN 2026-12)
Owner: open https://signpath.org/apply and paste the answers below.
Prerequisite: 2FA enabled on the GitHub account (SignPath requires MFA).

- **Project name:** Heltava Browser
- **Repository URL:** https://github.com/Playerz-4/heltava-browser
- **Download / releases URL:** https://github.com/Playerz-4/heltava-browser/releases
- **Project homepage:** https://github.com/Playerz-4/heltava-browser (README)
- **License:** MIT (OSI-approved; LICENSE file in repo root; Gecko-derived
  components remain MPL-2.0 upstream)
- **Description:** Heltava Browser is an independent open-source browser
  project. We distribute a native Windows preview executable (Win32/C++,
  no Chromium/WebView) built reproducibly by GitHub Actions (MSVC on
  windows-latest) from this public repository; a Gecko-based build is in
  development. Binaries are free via GitHub Releases. Unsigned builds are
  blocked for some Windows 11 users (Smart App Control), which is why we
  apply for trusted signing.
- **Build system:** GitHub Actions — `.github/workflows/windows-exe.yml`
  (build -> submit signing request -> verify signature -> publish).
- **Artifacts to sign:** `heltava.exe`, `heltava-test.exe`, `heltava-core.exe`
  (all carry ProductName/FileVersion version resources; artifact configuration in
  `.signpath/artifact-configurations/default.xml`).
- **Team roles:** Authors, Reviewers, Approvers — repository owner
  Playerz-4 holds all roles today; every external PR is reviewed before
  merge; every release-signing request is approved by hand.
- **Code-signing policy:** README section "Code signing policy" (includes
  the planned statement "Free code signing provided by SignPath.io,
  certificate by SignPath Foundation" and the privacy statement).
- **Privacy policy:** docs/PRIVACY_AND_SECURITY.md (the app sends no data
  anywhere unless the user explicitly opens a page or runs a search).

After approval (10 min): install the SignPath GitHub App on the repo;
create project + `release-signing` policy + `default` artifact config;
then repo Settings -> Secrets and variables -> Actions:
secret `SIGNPATH_API_TOKEN`, variables `SIGNPATH_ORGANIZATION_ID`,
`SIGNPATH_PROJECT_SLUG`, `SIGNPATH_SIGNING_POLICY_SLUG`. Next tag is
signed automatically (CI hard-fails if the signature is not Valid).
