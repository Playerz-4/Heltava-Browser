# Microsoft Store submission — the free route to a Microsoft-signed Heltava

## Why this route
Every Windows block so far (Smart App Control, Defender PUA, browser
download warnings, school-PC policy) has the same root cause: Heltava's
download is an unknown, self-signed `heltava.exe`. Microsoft does not
trust self-signed certificates, and neither do school/work policies.

The Microsoft Store removes the root cause:
- Individual developer registration is **free** (no card required).
- You submit the app as an **MSIX package, unsigned**. After it passes
  certification, **Microsoft signs it with Microsoft's own certificate**.
- Store-installed apps are accepted by SmartScreen / Smart App Control /
  Defender reputation in a way a website-downloaded self-signed exe is
  not.

## The one requirement: a parent/guardian
The account holder here is 13. A minor can hold the account, but a
**parent or guardian must agree to the Microsoft account / developer
terms and handle any legal or payment-related steps**. Do not use fake
birthdays or someone else's identity — that gets accounts banned.

## What is already prepared in this repo
- `packaging/windows/msix/Package.appxmanifest` — package manifest.
  Its `Identity Name` / `Publisher` are **placeholders**: Partner Center
  shows the exact values for the reserved app name; paste them in before
  the final package build (Publisher looks like
  `CN=12345678-1234-1234-1234-123456789012`).
- `packaging/windows/msix/Assets/` — generated logo tiles
  (regenerate with `make_assets.py`).
- The kit packages with `makeappx` (Windows SDK) from a staging folder
  containing `heltava.exe`, `TROUBLESHOOT.txt`, `AppxManifest.xml`
  (copy of the manifest) and `Assets\`. (CI's MSIX artifact step was
  removed at the maintainer's request — the shipped download is the
  exe; re-add that step when you actually submit.) The package stays
  unsigned on purpose: the Store signs it. An unsigned MSIX is **not**
  installable by sideloading (Windows will refuse,
  `0x80073D2B`-class errors) — that is expected.

## Submission steps (with your parent/guardian)
1. Together, register at https://storedeveloper.microsoft.com
   (Individual account, free).
2. In Partner Center: **Apps and games → New product → MSIX or PWA app**,
   reserve the name **Heltava Browser** (or closest available).
3. Open the product's **Product identity** page and copy the shown
   `Package/Identity/Name` and `Package/Properties/PublisherDisplayName`
   / publisher value into `Package.appxmanifest`, commit, and tag a new
   release so CI rebuilds the MSIX with the exact identity.
4. Download the `heltava-msix-unsigned` artifact from that CI run and
   upload it under **Packages**.
5. Fill in the listing: description, screenshots (the Assets tiles are
   provided; app screenshots you take yourself), age rating (the
   questionnaire; a browser is typically IARC 3+ / "Parental Guidance"
   depending on answers), pricing **Free**, availability worldwide.
6. Submit for certification. Typical turnaround: 1–3 business days.
   If it fails, the report names exact policies — fix and resubmit.
7. After approval, Heltava installs from the Microsoft Store, signed by
   Microsoft, auto-updated by the Store.

## Limits, honestly
- Store-signed builds **cannot** be downloaded from GitHub/website and
  sideloaded; Store distribution only. The GitHub zip stays as the
  self-signed preview for personal PCs.
- Certification is Microsoft's call; browsers are allowed (Edge/Firefox/
  Chrome-class apps ship in the Store), but policies must be met.
- The Store build is still the native **preview** app (WebView2 preview
  engine) until the Gecko build exists; label it as such in the listing.
