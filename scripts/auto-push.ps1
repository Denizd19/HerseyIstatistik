$repoPath = "C:\dev\herseysstatistik"
Set-Location $repoPath
$debounceSeconds = 45
$lastChange = Get-Date
$pending = $false
$watcher = New-Object System.IO.FileSystemWatcher $repoPath -Property @{ IncludeSubdirectories = $true; EnableRaisingEvents = $true }
$ignorePattern = "\\(\.git|node_modules|dist|\.gev-cache|\.agent)\\"
$onChange = { param($s,$e) if ($e.FullPath -match $ignorePattern) { return }; $script:lastChange = Get-Date; $script:pending = $true }
Register-ObjectEvent $watcher Changed -Action $onChange | Out-Null
Register-ObjectEvent $watcher Created -Action $onChange | Out-Null
Register-ObjectEvent $watcher Deleted -Action $onChange | Out-Null
Register-ObjectEvent $watcher Renamed -Action $onChange | Out-Null
Write-Host "Auto-push active on $repoPath"
while ($true) {
  Start-Sleep -Seconds 5
  if ($pending -and ((Get-Date) - $lastChange).TotalSeconds -ge $debounceSeconds) {
    $pending = $false
    if (git status --porcelain) {
      git add -A
      git commit -m "chore(sync): auto-update $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
      git pull --rebase origin main
      git push origin main
    }
  }
}
