@echo off
REM Build heltava.exe with MSVC (run inside a VS Developer Command Prompt,
REM or via ilammy/msvc-dev-cmd in GitHub Actions).
setlocal
cd /d %~dp0
if not exist ..\..\dist mkdir ..\..\dist
rc /nologo app.rc || exit /b 1
set WV2DEF=
set WV2INC=
set WV2LIB=
if defined WV2_SDK set WV2DEF=/DHELTAVA_WEBVIEW2
if defined WV2_SDK set WV2INC=/I"%WV2_SDK%\build\native\include"
if defined WV2_SDK set WV2LIB="%WV2_SDK%\build\native\x64\WebView2LoaderStatic.lib"
cl /nologo /O2 /EHsc /MT /std:c++17 /DUNICODE /D_UNICODE %WV2DEF% %WV2INC% src\main.cpp app.res /link /SUBSYSTEM:WINDOWS winhttp.lib comctl32.lib user32.lib gdi32.lib ole32.lib oleaut32.lib advapi32.lib version.lib %WV2LIB% /GUARD:CF /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /Brepro /OUT:..\..\dist\heltava.exe || exit /b 1
echo Built: dist\heltava.exe (MSVC, native preview - not the Gecko build)
