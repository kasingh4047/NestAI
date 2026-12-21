# Saves your Cloudflare Workers AI details (the FREE AI image option) for the NestAI backend.
# The API token is typed hidden. Only the two Cloudflare lines in config/application.properties change.
# Usage (from the backend folder):  powershell -ExecutionPolicy Bypass -File .\set-cloudflare-ai.ps1
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "config-helpers.ps1")

Write-Host "Cloudflare Account ID (32 characters; shown in the Cloudflare dashboard > Workers AI > 'Use REST API'):" -ForegroundColor Cyan
$account = (Read-Host "Account ID").Trim()
if ($account -notmatch '^[0-9a-fA-F]{32}$') {
    Write-Host "That doesn't look like a Cloudflare Account ID (32 letters/numbers 0-9, a-f). Nothing was saved." -ForegroundColor Red
    exit 1
}

Write-Host "Paste the Workers AI API token (needs 'Workers AI - Read' and 'Workers AI - Edit'). Typing is hidden:" -ForegroundColor Cyan
$token = Read-Secret "API token"
if ($token.Length -lt 30 -or $token -match '\s') {
    Write-Host "That doesn't look like a Cloudflare API token. Nothing was saved." -ForegroundColor Red
    exit 1
}

Set-NestaiSetting "nestai.ai.cloudflare.account-id" $account | Out-Null
$file = Set-NestaiSetting "nestai.ai.cloudflare.api-token" $token
$token = $null
Write-Host "Saved to $file" -ForegroundColor Green
Write-Host "Now restart the backend. The AI Design Studio will show 'Live AI - Cloudflare Workers AI (free)'." -ForegroundColor Green
