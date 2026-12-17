# Restores a backup into a throw-away database and checks it. The shop data is not touched.
#   .\scripts\restore-test.ps1                      (newest backup)
#   .\scripts\restore-test.ps1 backups\chakki-2026-12-17.dump
param([string]$File)
Set-Location (Join-Path $PSScriptRoot '..')

function Invoke-Compose {
  docker compose @args
  if ($LASTEXITCODE -ne 0) { throw "Failed: docker compose $($args -join ' ')" }
}

if (-not $File) {
  $latest = Get-ChildItem backups\chakki-*.dump | Sort-Object Name | Select-Object -Last 1
  if (-not $latest) { throw 'No backup found in the backups folder' }
  $File = $latest.FullName
}
if (-not (Test-Path $File)) { throw "No such file: $File" }

Invoke-Compose cp $File postgres:/tmp/check.dump
Invoke-Compose exec -T postgres dropdb -U chakki --if-exists chakki_restore_check
Invoke-Compose exec -T postgres createdb -U chakki chakki_restore_check
try {
  Invoke-Compose exec -T postgres pg_restore -U chakki -d chakki_restore_check --exit-on-error /tmp/check.dump
  $sql = 'select count(*) from (select c.id from customers c left join ledger_entries l on l.customer_id = c.id group by c.id having c.wallet_kg <> coalesce(sum(l.wheat_kg_delta), 0)) x'
  $bad = Invoke-Compose exec -T postgres psql -U chakki -d chakki_restore_check -tAc $sql
  $count = Invoke-Compose exec -T postgres psql -U chakki -d chakki_restore_check -tAc 'select (select count(*) from customers) || '' customers, '' || (select count(*) from ledger_entries) || '' ledger rows'''
  if ("$bad".Trim() -ne '0') { throw "$bad wallet(s) do not match their ledger" }
  Write-Host "RESTORE TEST PASSED: $File ($count)"
} finally {
  docker compose exec -T postgres dropdb -U chakki --if-exists chakki_restore_check
  docker compose exec -T -u root postgres rm -f /tmp/check.dump
}
