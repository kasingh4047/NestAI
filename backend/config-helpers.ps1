# Shared helper for the key-setup scripts: sets "name=value" in backend/config/application.properties
# (git-ignored), replacing an existing line or appending, and never touching other settings.
function Set-NestaiSetting {
    param([string]$Name, [string]$Value)
    $configDir = Join-Path $PSScriptRoot "config"
    $configFile = Join-Path $configDir "application.properties"
    New-Item -ItemType Directory -Force -Path $configDir | Out-Null
    $lines = @()
    if (Test-Path $configFile) { $lines = @(Get-Content -Path $configFile) }
    else { $lines = @("# Local secrets for the NestAI backend. This file is ignored by git - never commit or share it.") }
    $found = $false
    $pattern = '^\s*' + [regex]::Escape($Name) + '\s*='
    $lines = @($lines | ForEach-Object {
        if ($_ -match $pattern) { $found = $true; "$Name=$Value" } else { $_ }
    })
    if (-not $found) { $lines += "$Name=$Value" }
    $lines | Set-Content -Path $configFile -Encoding ascii
    return $configFile
}

function Read-Secret {
    param([string]$Prompt)
    $secure = Read-Host -AsSecureString $Prompt
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim().Trim('"').Trim("'") }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
