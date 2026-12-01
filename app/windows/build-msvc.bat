@echo off
REM Build heltava.exe with MSVC (run inside a VS Developer Command Prompt,
REM or via ilammy/msvc-dev-cmd in GitHub Actions).
setlocal
cd /d %~dp0
if not exist ..\..\dist mkdir ..\..\dist
rc /nologo app.rc || exit /b 1
cl /nologo /O2 /EHsc /MT /std:c++17 /DUNICODE /D_UNICODE src\main.cpp app.res /link /SUBSYSTEM:WINDOWS winhttp.lib comctl32.lib user32.lib gdi32.lib /GUARD:CF /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /Brepro /OUT:..\..\dist\heltava.exe || exit /b 1
cl /nologo /O2 /EHsc /MT /std:c++17 /DUNICODE /D_UNICODE src\main_test.cpp /link /SUBSYSTEM:WINDOWS user32.lib gdi32.lib /GUARD:CF /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /Brepro /OUT:..\..\dist\heltava-test.exe || exit /b 1
cl /nologo /O2 /EHsc /MT /std:c++17 /DUNICODE /D_UNICODE src\main_core.cpp app.res /link /SUBSYSTEM:WINDOWS /GUARD:CF /DYNAMICBASE /NXCOMPAT /HIGHENTROPYVA /Brepro winhttp.lib comctl32.lib user32.lib gdi32.lib /OUT:..\..\dist\heltava-core.exe || exit /b 1
echo Built: dist\heltava.exe (MSVC, native preview - not the Gecko build)
