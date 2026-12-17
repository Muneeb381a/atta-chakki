# Replaces ALL shop data with the contents of a backup.
#   .\scripts\restore.ps1 backups\chakki-2026-12-17.dump
param([Parameter(Mandatory = $true)][string]$File)
$File = (Resolve-Path $File -ErrorAction Stop).Path
Set-Location (Join-Path $PSScriptRoot '..')

function Invoke-Compose {
  docker compose @args
  if ($LASTEXITCODE -ne 0) { throw "Failed: docker compose $($args -join ' ')" }
}

# Never start replacing data with a file that cannot be restored.
& "$PSScriptRoot\restore-test.ps1" $File
if (-not $?) { throw 'This backup cannot be restored; nothing was changed' }

$answer = Read-Host "Everything entered after this backup will be LOST. Type RESTORE to continue"
if ($answer -cne 'RESTORE') { Write-Host 'Nothing was changed'; exit 1 }

$safety = "backups\before-restore-$(Get-Date -Format yyyy-MM-dd-HHmmss).dump"
Invoke-Compose stop api
Invoke-Compose exec -T postgres pg_dump -U chakki -Fc -f /tmp/safety.dump chakki
Invoke-Compose cp postgres:/tmp/safety.dump $safety
Write-Host "Current data saved to $safety"

Invoke-Compose cp $File postgres:/tmp/restore.dump
Invoke-Compose exec -T postgres dropdb -U chakki --force chakki
Invoke-Compose exec -T postgres createdb -U chakki chakki
Invoke-Compose exec -T postgres pg_restore -U chakki -d chakki --exit-on-error /tmp/restore.dump
Invoke-Compose start api
Write-Host 'Restore finished'
