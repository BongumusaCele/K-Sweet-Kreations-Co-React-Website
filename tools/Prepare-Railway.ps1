[CmdletBinding()]
param(
    [string]$BackendRepositoryPath = '',
    [switch]$ValidateOnly
)
$ErrorActionPreference = 'Stop'
$repository = Split-Path $PSScriptRoot -Parent
if (-not $BackendRepositoryPath) { $BackendRepositoryPath = Join-Path $repository '../K-Sweet-Kreations-Co-Web-API' }
$backendRepository = [IO.Path]::GetFullPath($BackendRepositoryPath)
$manifestPath = Join-Path $repository 'deploy/railway/release.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if ($manifest.backendRepository -ne 'BongumusaCele/K-Sweet-Kreations-Co-Backend-API' -or $manifest.backendCommit -notmatch '^[a-f0-9]{40}$') {
    throw 'Commit a release manifest containing the reviewed backend main commit before packaging.'
}
function Invoke-ReleaseGit([string]$Path, [string[]]$Arguments) {
    $result = & git -c "safe.directory=$Path" -C $Path @Arguments
    if ($LASTEXITCODE -ne 0) { throw ('Git release verification failed: ' + ($Arguments -join ' ')) }
    return $result
}
function Assert-MainRelease([string]$Path, [string]$ExpectedRepository, [string]$ExpectedCommit = '') {
    $origin = [string](Invoke-ReleaseGit $Path @('config','--get','remote.origin.url'))
    $normalized = ($origin -replace '^git@github.com:', 'https://github.com/') -replace '\.git/?$', ''
    if ($normalized.TrimEnd('/') -ne ('https://github.com/' + $ExpectedRepository)) { throw 'Release sources must come from the expected GitHub repository.' }
    $branch = [string](Invoke-ReleaseGit $Path @('rev-parse','--abbrev-ref','HEAD'))
    $inActions = $env:GITHUB_ACTIONS -eq 'true' -and $env:GITHUB_REF -eq 'refs/heads/main'
    if ($branch -ne 'main' -and -not ($inActions -and $branch -eq 'HEAD')) {
        throw 'Deployments require main. Commit changes and merge the pull request into GitHub main first.'
    }
    $dirty = @(Invoke-ReleaseGit $Path @('status','--porcelain','--untracked-files=normal'))
    if ($dirty.Count) { throw 'Release checkout has uncommitted files. Commit and merge them before deploying.' }
    $head = [string](Invoke-ReleaseGit $Path @('rev-parse','HEAD'))
    if ($ExpectedCommit -and $head -ne $ExpectedCommit) { throw 'The backend checkout does not match the committed release manifest.' }
    Invoke-ReleaseGit $Path @('fetch','--no-tags','origin','main:refs/remotes/origin/main') | Out-Null
    & git -c "safe.directory=$Path" -C $Path merge-base --is-ancestor $head refs/remotes/origin/main
    if ($LASTEXITCODE -ne 0) { throw 'Release commit is not merged into GitHub main.' }
    return $head
}
$frontendCommit = Assert-MainRelease $repository 'BongumusaCele/K-Sweet-Kreations-Co-React-Website'
$backendCommit = Assert-MainRelease $backendRepository $manifest.backendRepository $manifest.backendCommit
if ($ValidateOnly) { Write-Output 'Both clean release commits are on GitHub main.'; return }
$releaseName = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + $frontendCommit.Substring(0, 10)
$releasePath = Join-Path $repository ('.railway-deploy/' + $releaseName)
if (Test-Path -LiteralPath $releasePath) { throw 'This release folder already exists; do not overwrite it.' }
$frontendPath = Join-Path $releasePath 'frontend'
$backendPath = Join-Path $releasePath 'backend'
New-Item -ItemType Directory -Path $frontendPath,$backendPath -Force | Out-Null
$frontendTar = Join-Path $repository ('.railway-deploy/' + $releaseName + '-frontend.tar')
$backendTar = Join-Path $repository ('.railway-deploy/' + $releaseName + '-backend.tar')
Invoke-ReleaseGit $repository @('archive','--format=tar',('--output=' + $frontendTar),$frontendCommit,'--','package.json','package-lock.json','index.html','vite.config.js','src','public','deploy/railway','tools/Wait-RailwayRelease.mjs') | Out-Null
& tar -xf $frontendTar -C $frontendPath
if ($LASTEXITCODE -ne 0) { throw 'Could not extract the committed frontend.' }
$apiDirectory = 'K-Sweet-Kreations-Co-Backend-API'
$available = @(Invoke-ReleaseGit $backendRepository @('ls-tree','--name-only',($backendCommit + ':' + $apiDirectory)))
$allowed = @('Program.cs','K-Sweet-Kreations-Co-Backend-API.csproj','Controllers','Data','Dtos','Enums','Factories','Middleware','Migrations','Models','Observers','Repositories','Seeders','Services','Strategies')
$backendFiles = @($allowed | Where-Object { $available -contains $_ } | ForEach-Object { $apiDirectory + '/' + $_ })
Invoke-ReleaseGit $backendRepository (@('archive','--format=tar',('--output=' + $backendTar),$backendCommit,'--') + $backendFiles) | Out-Null
& tar -xf $backendTar -C $backendPath --strip-components=1
if ($LASTEXITCODE -ne 0) { throw 'Could not extract the committed backend.' }
@{
    Jwt=@{Issuer='KSweetKreationsAPI'; Audience='KSweetKreationsClients'; ExpiryMinutes=60}
    Stitch=@{PaymentMethods=@($manifest.paymentMethods | Where-Object { $_ -in @('CARD','APPLE_PAY','GOOGLE_PAY') })}
    AllowedHosts='*'
    Logging=@{LogLevel=@{Default='Warning'; 'Microsoft.AspNetCore'='Warning'}}
} | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 (Join-Path $backendPath 'appsettings.json')
New-Item -ItemType Directory -Path (Join-Path $backendPath 'wwwroot') -Force | Out-Null
foreach ($name in @('Dockerfile','start.sh','railway.json','.dockerignore')) {
    Copy-Item -LiteralPath (Join-Path $frontendPath ('deploy/railway/' + $name)) -Destination $releasePath
}
$entry = Join-Path $releasePath 'start.sh'
[IO.File]::WriteAllText($entry, [IO.File]::ReadAllText($entry).Replace("`r`n", "`n"), [Text.UTF8Encoding]::new($false))
@{frontendCommit=$frontendCommit;backendCommit=$backendCommit;createdAt=[DateTime]::UtcNow.ToString('o')} |
    ConvertTo-Json | Set-Content -Encoding UTF8 (Join-Path $releasePath 'release.json')
$forbidden = @(Get-ChildItem -LiteralPath $releasePath -Recurse -Force -File | Where-Object {
    $_.Name -match '^\.env|\.local\.|\.bak$|\.mdf$|\.ldf$|\.pfx$|secrets\.json$' -or $_.FullName -match '[\\/](PrivateUploads|node_modules|\.git|bin|obj|\.deployment-private)[\\/]'
})
if ($forbidden.Count) { throw 'Private or generated artifacts found in the release. Do not upload it.' }
Write-Host 'Prepared an immutable release from commits merged into both GitHub main branches.' -ForegroundColor Green
Write-Output $releasePath
