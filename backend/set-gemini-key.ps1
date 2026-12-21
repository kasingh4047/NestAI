# Saves your Google Gemini API key for the NestAI backend without showing it on screen.
# Only the Gemini key line in config/application.properties is changed; other settings are kept.
# Usage (from the backend folder):
#   %SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -ExecutionPolicy Bypass -File .\set-gemini-key.ps1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "config-helpers.ps1")

Write-Host "Paste your Gemini API key from Google AI Studio (aistudio.google.com > Get API key). Typing is hidden:" -ForegroundColor Cyan
$key = Read-Secret "Gemini API key"

if ($key.Length -lt 20 -or $key -match '\s') {
    Write-Host "That doesn't look like a Gemini API key. Nothing was saved." -ForegroundColor Red
    exit 1
}

$file = Set-NestaiSetting "nestai.ai.gemini.api-key" $key
$key = $null
Write-Host "Saved to $file" -ForegroundColor Green
Write-Host "Note: Gemini image generation is billed per image (no free tier for image output)." -ForegroundColor Yellow
Write-Host "Now restart the backend. The AI Design Studio will show 'Live AI - Google Gemini'." -ForegroundColor Green
