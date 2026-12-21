[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$repository = 'BongumusaCele/K-Sweet-Kreations-Co-React-Website'
$cli = Get-Command gh -ErrorAction SilentlyContinue
if ($cli) { $cliPath = $cli.Source } else {
    $privatePath = Join-Path $PSScriptRoot '../.deployment-private/github-cli-path.txt'
    if (-not (Test-Path -LiteralPath $privatePath)) { throw 'Install GitHub CLI and sign in with gh auth login first.' }
    $cliPath = (Get-Content -LiteralPath $privatePath -Raw).Trim()
}
$secret = Read-Host 'Railway project token for production (hidden; never paste in chat)' -AsSecureString
$pointer = [IntPtr]::Zero
$previous = $env:GH_TOKEN
try {
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if ([string]::IsNullOrWhiteSpace($token)) { throw 'No token entered.' }
    if (-not $env:GH_TOKEN) {
        $entries = "protocol=https`nhost=github.com`n`n" | git credential fill
        foreach ($entry in $entries) {
            if ($entry.StartsWith('password=')) { $env:GH_TOKEN = $entry.Substring(9) }
        }
        $entries = $null
    }
    $token | & $cliPath secret set RAILWAY_TOKEN --env railway-sandbox --repo $repository
    if ($LASTEXITCODE -ne 0) { throw 'GitHub did not save the deployment secret.' }
    Write-Host 'Deployment secret saved to GitHub environment railway-sandbox. No deployment started.' -ForegroundColor Green
} finally {
    $token = $null
    $secret.Dispose()
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -eq $previous) { Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue } else { $env:GH_TOKEN = $previous }
}
