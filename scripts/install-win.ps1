& {
  $ErrorActionPreference = "Stop"
  $ProgressPreference = 'SilentlyContinue'

  $Repo = "Ryan6186/naiwa-desktop-pet"
  $AllowedPrefix = "https://github.com/Ryan6186/naiwa-desktop-pet/releases/download/"

  Write-Host "==> 正在获取 $Repo 最新 Windows 安装包..." -ForegroundColor Cyan

  $Release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers @{ "User-Agent" = "naiwa-installer" }
  $Asset = $Release.assets | Where-Object {
    $_.name -like "Naiwa-Desktop-Pet-Setup-*.exe" -and $_.browser_download_url -like "$AllowedPrefix*"
  } | Select-Object -First 1

  if (-not $Asset) {
    throw "未找到合法的 Windows 安装包，请手动打开 https://github.com/$Repo/releases 下载。"
  }

  $OutFile = Join-Path $env:TEMP $Asset.name
  Write-Host "==> 正在下载: $($Asset.browser_download_url)" -ForegroundColor Cyan
  Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $OutFile

  Write-Host "==> 下载完成，正在启动安装向导..." -ForegroundColor Green
  Start-Process -FilePath $OutFile
}
