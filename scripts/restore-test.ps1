# Restores a backup into a throw-away Postgres container and checks it. The shop data is not touched.
#   .\scripts\restore-test.ps1                      (newest backup)
#   .\scripts\restore-test.ps1 backups\chakki-2026-12-17.dump
param([string]$File)
Set-Location (Join-Path $PSScriptRoot '..')
$name = 'chakki-restore-check'

function Invoke-Docker {
  docker @args
  if ($LASTEXITCODE -ne 0) { throw "Failed: docker $($args -join ' ')" }
}

if (-not $File) {
  $latest = Get-ChildItem backups\chakki-*.dump | Sort-Object Name | Select-Object -Last 1
  if (-not $latest) { throw 'No backup found in the backups folder' }
  $File = $latest.FullName
}
if (-not (Test-Path $File)) { throw "No such file: $File" }

docker ps -aq --filter "name=^$name$" | ForEach-Object { docker rm -f $_ | Out-Null }
Invoke-Docker run -d --name $name -e POSTGRES_PASSWORD=check postgres:18-alpine | Out-Null
try {
  # -h 127.0.0.1: the temporary server used during initialisation does not listen on TCP.
  $ready = $false
  foreach ($i in 1..60) {
    docker exec $name pg_isready -q -h 127.0.0.1 -U postgres
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 1
  }
  if (-not $ready) { throw 'The check database did not start' }
  Invoke-Docker cp $File "${name}:/tmp/check.dump"
  Invoke-Docker exec $name pg_restore -U postgres -d postgres --no-owner --no-privileges --exit-on-error /tmp/check.dump
  $sql = 'select count(*) from (select c.id from customers c left join ledger_entries l on l.customer_id = c.id group by c.id having c.wallet_kg <> coalesce(sum(l.wheat_kg_delta), 0)) x'
  $bad = Invoke-Docker exec $name psql -U postgres -tAc $sql
  $count = Invoke-Docker exec $name psql -U postgres -tAc 'select (select count(*) from customers) || '' customers, '' || (select count(*) from ledger_entries) || '' ledger rows'''
  if ("$bad".Trim() -ne '0') { throw "$bad wallet(s) do not match their ledger" }
  Write-Host "RESTORE TEST PASSED: $File ($count)"
} finally {
  docker rm -f -v $name | Out-Null
}
