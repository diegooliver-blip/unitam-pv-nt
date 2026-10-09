# Registra el supervisor (`erp-siempre-conectado.ps1`) como tarea de Windows
# «Al iniciar sesión» del usuario actual, oculta y con reinicio si falla. No pide admin.
# Correr una vez:  powershell -ExecutionPolicy Bypass -File scripts\instalar-erp-siempre-conectado.ps1
# Quitarlo:        Unregister-ScheduledTask -TaskName "UNITAM ERP siempre conectado" -Confirm:$false

$script = Join-Path $PSScriptRoot "erp-siempre-conectado.ps1"
$accion = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$disparo = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "UNITAM ERP siempre conectado" -Action $accion -Trigger $disparo `
  -Settings $ajustes -Description "VPN + bridge del ERP + túnel de Cloudflare; ver scripts/erp-siempre-conectado.ps1" -Force | Out-Null
Start-ScheduledTask -TaskName "UNITAM ERP siempre conectado"
Write-Output "Tarea registrada y arrancada."
