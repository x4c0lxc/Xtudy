; Assisted installer and uninstaller, with explicit data-preservation text.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TEXT "$(XtudyUninstallText)"
  !insertmacro MUI_UNPAGE_WELCOME
!macroend

!macro customHeader
  LangString XtudyUninstallText 2052 "此向导将卸载 Xtudy 应用和快捷方式。$\r$\n$\r$\n讲义、词典、学习记录和 AI 配置将保留，重新安装后可继续使用。$\r$\n$\r$\n请先关闭 Xtudy 及其 PDF 窗口，然后继续。"
  LangString XtudyUninstallText 1033 "This wizard removes Xtudy and its shortcuts.$\r$\n$\r$\nYour PDFs, dictionary, progress and AI settings will be kept for reinstallation.$\r$\n$\r$\nClose Xtudy and its PDF windows before continuing."
!macroend

; Repair ONLY the registered current-user Xtudy installation's uninstaller.
; Old macOS-cross-built uninstallers fail CRC before an overwrite update can run.
; The replacement was extracted with its icon patch and CRC verified at build time.
!macro customInit
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Xtudy-0.X.1"
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  ReadRegStr $R0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $R1 HKCU "${UNINSTALL_REGISTRY_KEY}" UninstallString
  ${If} $R0 != ""
  ${AndIf} $R1 != ""
    Push "$R1"
    Call GetInQuotes
    Pop $R2
    ${GetParent} "$R2" $R3
    ${If} $R3 == $R0
    ${AndIf} ${FileExists} "$R0\resources\app.asar"
      ${GetFileName} "$R2" $R3
      ${If} $R3 == "Uninstall Xtudy.exe"
      ${OrIf} $R3 == "Uninstall 课前.exe"
      ${OrIf} $R3 == "Uninstall LectureStudy.exe"
        ${If} ${FileExists} "$R0\Xtudy.exe"
        ${OrIf} ${FileExists} "$R0\课前.exe"
        ${OrIf} ${FileExists} "$R0\LectureStudy.exe"
          InitPluginsDir
          File /oname=$PLUGINSDIR\xtudy-verified-uninstaller.exe "${UNINSTALLER_OUT_FILE}"
          ClearErrors
          CopyFiles /SILENT "$PLUGINSDIR\xtudy-verified-uninstaller.exe" "$R2"
          ${If} ${Errors}
            MessageBox MB_OK|MB_ICONSTOP "Unable to repair the existing Xtudy uninstaller. Close Xtudy and retry." /SD IDOK
            Abort
          ${EndIf}
        ${EndIf}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend
