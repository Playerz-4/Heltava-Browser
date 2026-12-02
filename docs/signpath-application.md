# SignPath application — copy-paste kit (Route A, CHOSEN 2026-12)
Owner: open https://signpath.org/apply and paste the answers below.
Prerequisite: 2FA enabled on the GitHub account (SignPath requires MFA) — done 2026-12-01.

**Young maintainer note (project owner is 13):** code signing is based on legal
ownership/responsibility (SignPath's own terms say certificates attach to a legal
entity), and the form creates an account in a real name + email and asks the
applicant to agree to a Code of Conduct and personal-data processing. So: do NOT
fill it in with fake details, and do NOT do it alone — a parent/guardian should
sit with you, and the First Name / Last Name / Email fields should be THEIRS
(they become the SignPath account holder and release Approver; you stay the
developer/Author). Never share passwords, 2FA codes, or the API token with
anyone — including in this chat or GitHub issues; tokens go only into the
official signpath.org site and GitHub repo Settings. If no adult is available
yet, park the application — development continues unsigned meanwhile.
Fields below match the live form at signpath.org/apply (verified 2026-12-01).
Anything in <angle brackets> is personal to the owner — never share tokens in chat/issues.

- **Project Name:** Heltava Browser
- **Repository URL:** https://github.com/Playerz-4/heltava-browser
- **Homepage URL:** https://github.com/Playerz-4/heltava-browser
- **Download URL:** https://github.com/Playerz-4/heltava-browser/releases
  (the README on the homepage carries the required statement:
  "Free code signing provided by SignPath.io, certificate by SignPath Foundation.")
- **Privacy Policy URL:** https://github.com/Playerz-4/heltava-browser/blob/main/docs/PRIVACY_AND_SECURITY.md
- **Wikipedia URL:** (leave blank)
- **Tagline:** An independent open-source browser project focused on user control and privacy.
- **Category:** Other
- **Description:** Heltava Browser is an independent open-source browser
  project. We distribute a native Windows preview executable built
  reproducibly by GitHub Actions from this public repository; a Gecko-based
  build is in development. The software is free via GitHub Releases.
  Unsigned builds are blocked for some Windows 11 users by Smart App
  Control, which is why we apply for trusted signing through the
  SignPath Foundation.
- **Reputation:** Public development on GitHub:
  repository https://github.com/Playerz-4/heltava-browser —
  releases https://github.com/Playerz-4/heltava-browser/releases —
  pull request history https://github.com/Playerz-4/heltava-browser/pulls
  (new independent project; all development, CI builds, and releases are
  public and reproducible from the repository).
- **Maintainer Type:** Individual maintainer(s)
- **Build System:** GitHub Actions
- **First Name:** <your first name>
- **Last Name:** <your last name>
- **Email:** <your email — SignPath account + application notifications>
- **Company Name:** (leave blank)
- **Primary Discovery Channel:** AI / LLM tools
- **Please specify the exact source:** Recommended during AI-assisted code-signing research
- **Checkboxes:** tick the Code of Conduct agreement and the personal-data
  processing consent (both required). The marketing-communications box is
  optional.

Supporting facts SignPath may verify: MIT license (LICENSE in repo root),
code-signing policy in README ("Code signing policy" section), binaries are
built only by `.github/workflows/windows-exe.yml` from release tags, artifact
configuration in `.signpath/artifact-configurations/default.xml` (Authenticode
SHA-256 for all PE files: `heltava.exe`, `heltava-test.exe`, `heltava-core.exe`).

After approval (~10 min): install the SignPath GitHub App on the repo;
create project `heltava-browser` + `release-signing` policy + `default`
artifact configuration; then repo Settings -> Secrets and variables ->
Actions: secret `SIGNPATH_API_TOKEN`, variable `SIGNPATH_ORGANIZATION_ID`
(project/policy slugs default in CI). Next tag is signed automatically
(CI hard-fails if any signature is not Valid).
