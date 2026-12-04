# Asking school/work IT to allow Heltava (template)

If Heltava is blocked on a school or work laptop, that device is
managed: only the IT admins can allow an app, and they are allowed to
say no. Asking politely with real information is the legitimate route —
never try to disable the security settings yourself (they are normally
locked, and bypassing them usually breaks acceptable-use rules).

Tip: show your teacher first. A teacher vouching for a coding project
makes IT far more likely to help.

## Copy-paste request (fill in the blanks)

> Subject: Request to allow a student-built app for testing — Heltava Browser
>
> Hi IT team,
>
> I'm a student working on an open-source coding project, Heltava
> Browser: https://github.com/Playerz-4/heltava-browser
>
> I'd like to test the Windows build I publish there on my school
> laptop, but it is blocked (Windows Defender / download protection
> flags it as an unrecognised app). The blocker details:
>
> - App: heltava.exe (Windows preview build, version ______)
> - Download: https://github.com/Playerz-4/heltava-browser/releases
> - SHA-256: ______________________________ (published next to the
>   download as heltava.exe.sha256, verifiable with
>   `Get-FileHash .\heltava.exe -Algorithm SHA256`)
> - What Windows shows me: ______________________________ (quote the
>   message, e.g. from Windows Security > Protection history)
>
> Facts that may help your assessment:
> - Fully open source (MIT); the release binary is built from that
>   exact source by GitHub Actions — build logs are public:
>   https://github.com/Playerz-4/heltava-browser/actions
> - The exe is code-signed in CI with the project's self-signed
>   certificate (signature visible in the file's Properties >
>   Digital Signatures). I understand self-signing does not make it
>   Microsoft-trusted; that's why I'm asking you rather than working
>   around it.
> - The download also contains WebView2Loader.dll, which is
>   Microsoft's own signed WebView2 loader, unmodified.
> - It's a portable preview: no installer, writes settings only to
>   %LOCALAPPDATA%\Heltava, removable by deleting the folder.
>
> If you're able to allow this file (by hash or path) just on my
> device/account for project testing, I'd really appreciate it. If
> policy doesn't allow unvetted apps at all, I completely understand —
> please just let me know either way.
>
> Thanks for your time,
> ______ (name, class/form)

## If IT asks for more
- Source & build pipeline: `.github/workflows/windows-exe.yml` in the
  repo (MSVC build, then signing, Defender scan, smoke test — all logs
  public).
- Security posture: docs/PRIVACY_AND_SECURITY.md; signing status and
  limits: docs/SIGNING.md.
- Known honesty notes: self-signed ≠ Microsoft-trusted; new builds get
  new hashes, so a per-hash allow may need repeating per release —
  mentioning this up front is better than IT discovering it.
