; Heltava Browser — standalone NSIS installer skeleton (post-Gecko-build).
; This packages a built application directory (from `mach package`) into a
; Windows installer. It is NOT usable until a build exists: makensis will fail
; at the File step if $(DIST_DIR) has no heltava.exe — by design.
; Build:  makensis /DDIST_DIR=C:\path\to\dist\heltava /DVERSION=0.8.0 packaging\windows\heltava.nsi
!include "MUI2.nsh"
!ifndef DIST_DIR
  !error "DIST_DIR must point at the packaged Heltava application directory"
!endif
!ifndef VERSION
  !define VERSION "0.8.0-alpha"
!endif
Name "Heltava Browser"
OutFile "Heltava-${VERSION}-win64-setup.exe"
InstallDir "$PROGRAMFILES64\Heltava"
InstallDirRegKey HKLM "Software\Heltava" "InstallDir"
RequestExecutionLevel admin
SetCompressor /SOLID lzma

!define MUI_ICON "${DIST_DIR}\heltava.ico"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "..\..\LICENSE"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Heltava Browser" SecMain
  SetOutPath "$INSTDIR"
  File /r "${DIST_DIR}\*.*"
  WriteRegStr HKLM "Software\Heltava" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\Heltava" "Version" "${VERSION}"
  WriteRegStr HKLM "Software\Heltava" "Channel" "nightly"
  CreateDirectory "$SMPROGRAMS\Heltava"
  CreateShortcut "$SMPROGRAMS\Heltava\Heltava.lnk" "$INSTDIR\heltava.exe"
  CreateShortcut "$DESKTOP\Heltava.lnk" "$INSTDIR\heltava.exe"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Heltava" "DisplayName" "Heltava Browser (${VERSION})"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Heltava" "UninstallString" "$INSTDIR\uninstall.exe"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Heltava" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Heltava" "Publisher" "Heltava"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Heltava.lnk"
  RMDir /r "$SMPROGRAMS\Heltava"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\Heltava"
  DeleteRegKey /ifempty HKLM "Software\Heltava"
SectionEnd
