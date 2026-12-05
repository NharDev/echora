; Close a running Echora quietly before installing, updating or uninstalling,
; so people never see "file in use" errors.
!macro NSIS_HOOK_PREINSTALL
  nsExec::Exec 'taskkill /IM echora.exe /F'
  Sleep 400
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec 'taskkill /IM echora.exe /F'
  Sleep 400
!macroend
