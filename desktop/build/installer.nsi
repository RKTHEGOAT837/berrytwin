; BerryTwin for Windows — per-user installer (no admin rights needed).
; Built on Linux with NSIS's native makensis from the electron-builder output.
!define APP "BerryTwin"
!ifndef VERSION
  !define VERSION "2.0.0"
!endif
Unicode true
Name "${APP} ${VERSION}"
OutFile "release/BerryTwin-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\BerryTwin"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "build/icon.ico"
UninstallIcon "build/icon.ico"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "CompanyName" "KhetLabs"
VIAddVersionKey "FileDescription" "${APP} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "KhetLabs"
!include "MUI2.nsh"
!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\BerryTwin.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open BerryTwin"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  ; Close a running copy first (updates run while the app is open).
  nsExec::Exec 'taskkill /F /IM BerryTwin.exe'
  Sleep 800
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "release/win-unpacked/*.*"
  File "build/icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall BerryTwin.exe"
  CreateShortcut "$SMPROGRAMS\BerryTwin.lnk" "$INSTDIR\BerryTwin.exe" "" "$INSTDIR\icon.ico"
  CreateShortcut "$DESKTOP\BerryTwin.lnk" "$INSTDIR\BerryTwin.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "DisplayName" "BerryTwin"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "Publisher" "KhetLabs"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "UninstallString" '"$INSTDIR\Uninstall BerryTwin.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin" "NoModify" 1
  ; A silent update (/S) restarts the app itself.
  IfSilent 0 +2
    Exec '"$INSTDIR\BerryTwin.exe"'
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM BerryTwin.exe'
  Sleep 800
  Delete "$SMPROGRAMS\BerryTwin.lnk"
  Delete "$DESKTOP\BerryTwin.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\BerryTwin"
SectionEnd
