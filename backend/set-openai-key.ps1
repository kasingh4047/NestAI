# Saves your OpenAI API key for the NestAI backend without showing it on screen.
# Only the OpenAI key line in config/application.properties is changed; other settings are kept.
# Usage (from the backend folder):  powershell -ExecutionPolicy Bypass -File .\set-openai-key.ps1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "config-helpers.ps1")

Write-Host "Paste your OpenAI API key (it starts with sk-). Typing is hidden; press Enter when done." -ForegroundColor Cyan
$key = Read-Secret "OpenAI API key"

if (-not $key.StartsWith("sk-") -or $key.Length -lt 20 -or $key -match '\s') {
    Write-Host "That doesn't look like an OpenAI API key (it should start with 'sk-'). Nothing was saved." -ForegroundColor Red
    exit 1
}

$file = Set-NestaiSetting "nestai.ai.openai-api-key" $key
$key = $null
Write-Host "Saved to $file" -ForegroundColor Green
Write-Host "Now restart the backend so it picks up the key." -ForegroundColor Green
