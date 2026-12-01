# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

# NSIS branding defines for Heltava builds — structure mirrors
# browser/branding/nightly/branding.nsi in mozilla-esr128, values are Heltava's.
# BrandFullNameInternal is used for registry/filesystem values; keep stable.
!define BrandFullNameInternal "Heltava"
!define BrandFullName         "Heltava Browser"
!define CompanyName           "Heltava"
!define URLInfoAbout          "https://heltava.example"
!define HelpLink              "https://heltava.example/support"

!define URLStubDownloadX86 "https://heltava.example/download?os=win&lang=${AB_CD}&product=heltava"
!define URLStubDownloadAMD64 "https://heltava.example/download?os=win64&lang=${AB_CD}&product=heltava"
!define URLStubDownloadAArch64 "https://heltava.example/download?os=win64-aarch64&lang=${AB_CD}&product=heltava"
!define URLManualDownload "https://heltava.example/installer-help"
!define URLSystemRequirements "https://heltava.example/system-requirements"
!define Channel "nightly"

# Certificate identity is filled in only when Heltava has a code-signing cert.
# Dev/alpha builds are unsigned and must be labelled as such — never ship a
# fake CertName here.
!define CertNameDownload   ""
!define CertIssuerDownload ""
