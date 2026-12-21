[CmdletBinding()]
param(
    [string]$ProjectId = '2388e55a-6c5b-4968-9cb4-e6da83b11c69',
    [string]$EnvironmentId = '4a731c61-41dd-4b5a-8a5a-e950e56eab40',
    [string]$ServiceId = '2d850b0f-3c97-42ff-b67f-d837f03dafb7',
    [string]$WebsiteUrl = 'https://bakery-web-production-7d9b59b8.up.railway.app'
)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$adminFile=Join-Path $root '.deployment-private/railway-admin.local.json'
if (Test-Path -LiteralPath $adminFile) { throw 'Railway bootstrap credentials already exist. Do not generate replacements for an initialized database.' }
function New-Secret {
    $bytes=New-Object byte[] 32
    $random=[Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes); return [Convert]::ToBase64String($bytes) } finally { $random.Dispose() }
}
function Connection-Value([string]$value) { return '"' + $value.Replace('"','""') + '"' }
try {
    $pg = npx --yes @railway/cli variable list --service Postgres --json | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or -not $pg.PGHOST -or -not $pg.PGPASSWORD) { throw 'Could not read the new PostgreSQL connection variables.' }
    $runtimePassword=New-Secret
    $adminPassword=(New-Secret) + '#K9'
    $adminEmail='prospa.bongumusa@gmail.com'
    $migrationConnection='Host='+$pg.PGHOST+';Port='+$pg.PGPORT+';Database='+$pg.PGDATABASE+';Username='+$pg.PGUSER+';Password='+(Connection-Value $pg.PGPASSWORD)+';Include Error Detail=false'
    $runtimeConnection='Host='+$pg.PGHOST+';Port='+$pg.PGPORT+';Database='+$pg.PGDATABASE+';Username=ksk_app;Password='+(Connection-Value $runtimePassword)+';Include Error Detail=false'
    $variables=@{
        'ASPNETCORE_ENVIRONMENT'='Production'; 'Database__Provider'='PostgreSQL'; 'PORT'='8080'
        'ConnectionStrings__DefaultConnection'=$runtimeConnection
        'ConnectionStrings__MigrationConnection'=$migrationConnection
        'Deployment__InitializeOnStart'='true'; 'Deployment__ApplicationPassword'=$runtimePassword
        'Jwt__Key'=(New-Secret)
        'SeedAdmin__Enabled'='true'; 'SeedAdmin__Email'=$adminEmail; 'SeedAdmin__Password'=$adminPassword
        'Hosting__BehindProxy'='true'; 'Hosting__PersistKeysToDatabase'='true'
        'Storage__S3Endpoint'='${{bakery-media.ENDPOINT}}'
        'Storage__S3Bucket'='${{bakery-media.BUCKET}}'
        'Storage__S3Region'='${{bakery-media.REGION}}'
        'Storage__S3AccessKey'='${{bakery-media.ACCESS_KEY_ID}}'
        'Storage__S3SecretKey'='${{bakery-media.SECRET_ACCESS_KEY}}'
        'Stitch__Enabled'='false'; 'Brevo__Enabled'='false'
    }
    # The owner explicitly approved transferring these email settings to Railway.
    $secretsPath=Join-Path $env:APPDATA 'Microsoft/UserSecrets/7201e56e-b075-4b2e-9a8a-82a2dcbd2ff8/secrets.json'
    if (Test-Path -LiteralPath $secretsPath) {
        $local=Get-Content -LiteralPath $secretsPath -Raw | ConvertFrom-Json
        foreach ($key in @('ApiKey','SenderEmail','SenderName','BusinessEmail')) {
            $value=$local.('Brevo:'+$key)
            if ($value) { $variables['Brevo__'+$key]=[string]$value }
        }
    }
    $variables['Brevo__WebsiteUrl']=$WebsiteUrl
    $inputObject=@{input=@{projectId=$ProjectId;environmentId=$EnvironmentId;serviceId=$ServiceId;skipDeploys=$true;variables=$variables}}
    $inputObject | ConvertTo-Json -Depth 6 -Compress | npx --yes @railway/cli api --file (Join-Path $PSScriptRoot 'railway/variables.graphql') --variables '@-' --compact | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Railway rejected application variable configuration.' }
    New-Item -ItemType Directory -Path (Split-Path $adminFile -Parent) -Force | Out-Null
    @{email=$adminEmail;password=$adminPassword;website=$WebsiteUrl} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $adminFile
    $ownerSid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    icacls $adminFile /inheritance:r /grant:r "*${ownerSid}:(F)" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict the local administrator credential file.' }
    Write-Host 'Configured Railway variables privately. Initial Admin credentials are stored in the ignored, access-restricted local file.' -ForegroundColor Green
    Write-Host 'No email or payment was sent. Brevo and Stitch remain disabled for initial deployment.'
} finally {
    $pg=$null;$local=$null;$variables=$null;$inputObject=$null;$runtimePassword=$null;$adminPassword=$null;$migrationConnection=$null;$runtimeConnection=$null
}

