# Registra el supervisor (`erp-siempre-conectado.ps1`) como tarea de Windows
# «Al iniciar sesión» del usuario actual, oculta y con reinicio si falla. No pide admin.
# Correr una vez:  powershell -ExecutionPolicy Bypass -File scripts\instalar-erp-siempre-conectado.ps1
# Quitarlo:        Unregister-ScheduledTask -TaskName "UNITAM ERP siempre conectado" -Confirm:$false

$script = Join-Path $PSScriptRoot "erp-siempre-conectado.ps1"
$accion = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
$disparo = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
# Red de seguridad (16-oct): el supervisor salió con 0xC000013A y el reinicio por
# falla no lo relanzó; ahora la tarea lo vuelve a arrancar cada 5 min. IgnoreNew y
# el mutex del script evitan dos supervisores a la vez.
$cada5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$ajustes = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) `
  -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName "UNITAM ERP siempre conectado" -Action $accion -Trigger @($disparo, $cada5) `
  -Settings $ajustes -Description "VPN + bridge del ERP + túnel de Cloudflare; ver scripts/erp-siempre-conectado.ps1" -Force | Out-Null
Start-ScheduledTask -TaskName "UNITAM ERP siempre conectado"
Write-Output "Tarea registrada y arrancada."
