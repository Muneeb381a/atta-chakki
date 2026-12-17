# Replaces ALL shop data (local or Neon, whichever the app uses) with the contents of a backup.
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

$scripts = "${PSScriptRoot}:/scripts:ro"
$source = "${File}:/tmp/source.dump:ro"
$safety = "before-restore-$(Get-Date -Format yyyy-MM-dd-HHmmss).dump"
Invoke-Compose stop api
try {
  Invoke-Compose run --rm --no-deps -T api sh -c "pg_dump -Fc -f /backups/$safety `$(printf '%s' `$DATABASE_URL | sed 's/-pooler\././')"
  Write-Host "Current data saved in the backup folder as $safety"
  Invoke-Compose run --rm --no-deps -T -v $scripts -v $source api sh /scripts/restore-db.sh /tmp/source.dump
  Write-Host 'Restore finished'
} finally {
  Invoke-Compose start api
}
