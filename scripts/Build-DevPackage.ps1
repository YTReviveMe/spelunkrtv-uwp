$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$programFilesX86 = [Environment]::GetFolderPath('ProgramFilesX86')
$vswhere = Join-Path $programFilesX86 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path $vswhere)) { throw 'Visual Studio Installer was not found.' }
$installation = & $vswhere -latest -requires Microsoft.Component.MSBuild -property installationPath
if (-not $installation) { throw 'Visual Studio MSBuild was not found.' }
$msbuild = Join-Path $installation 'MSBuild\Current\Bin\MSBuild.exe'
$sdkBin = Join-Path $programFilesX86 'Windows Kits\10\bin'
$sdk = Get-ChildItem $sdkBin -Directory | Where-Object {
    Test-Path (Join-Path $_.FullName 'x64\signtool.exe')
} | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not (Test-Path $msbuild)) { throw 'Visual Studio MSBuild was not found.' }
if (-not $sdk) { throw 'Windows SDK SignTool was not found.' }
$signtool = Join-Path $sdk.FullName 'x64\signtool.exe'

& $msbuild (Join-Path $root 'SpelunkrXbox.sln') /restore /t:Rebuild /p:Configuration=Release /p:Platform=x64 /p:AppxPackageSigningEnabled=false /v:minimal /nologo
if ($LASTEXITCODE -ne 0) { throw 'The UWP build failed.' }

[xml]$sourceManifest = Get-Content (Join-Path $root 'SpelunkrXbox\Package.appxmanifest') -Raw
$version = $sourceManifest.SelectSingleNode("//*[local-name()='Identity']").GetAttribute('Version')
$packageName = $sourceManifest.SelectSingleNode("//*[local-name()='Identity']").GetAttribute('Name')
$packageDir = Join-Path $root "SpelunkrXbox\AppPackages\SpelunkrXbox_${version}_x64_Test"
$package = Join-Path $packageDir "SpelunkrXbox_${version}_x64.msix"
if (-not (Test-Path $package)) { throw "The UWP package was not found: $package" }
$dependencies = Join-Path $packageDir 'Dependencies\x64'

Add-Type -AssemblyName System.IO.Compression.FileSystem
function Read-AppxManifest([string]$path) {
    $zip = [System.IO.Compression.ZipFile]::OpenRead($path)
    try {
        $entry = $zip.GetEntry('AppxManifest.xml')
        if (-not $entry) { throw "No AppxManifest.xml in $path" }
        $reader = New-Object System.IO.StreamReader($entry.Open())
        try { return [xml]$reader.ReadToEnd() }
        finally { $reader.Dispose() }
    }
    finally { $zip.Dispose() }
}

$appManifest = Read-AppxManifest $package
$frameworks = @{}
Get-ChildItem $dependencies -Filter '*.appx' | ForEach-Object {
    $manifest = Read-AppxManifest $_.FullName
    $identity = $manifest.SelectSingleNode("//*[local-name()='Identity']")
    $frameworks[$identity.GetAttribute('Name')] = [pscustomobject]@{
        Version = [version]$identity.GetAttribute('Version')
        Path = $_.FullName
    }
}
$requiredDependencies = foreach ($dependency in $appManifest.SelectNodes("//*[local-name()='PackageDependency']")) {
    $name = $dependency.GetAttribute('Name')
    $minimum = [version]$dependency.GetAttribute('MinVersion')
    if (-not $frameworks.ContainsKey($name)) { throw "Missing framework file: $name" }
    if ($frameworks[$name].Version -lt $minimum) {
        throw "Framework $name is $($frameworks[$name].Version), but the app requires $minimum"
    }
    $frameworks[$name].Path
}

$subject = 'CN=SpelunkrTVUWPDev'
$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object {
    $_.Subject -eq $subject -and $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date).AddDays(7)
} | Select-Object -First 1
if (-not $cert) {
    $cert = New-SelfSignedCertificate -Type Custom -Subject $subject -FriendlyName 'SpelunkrTV UWP Dev package' `
        -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -KeyUsage DigitalSignature `
        -CertStoreLocation Cert:\CurrentUser\My `
        -TextExtension '2.5.29.37={text}1.3.6.1.5.5.7.3.3'
}

$dist = Join-Path $root "dist\xbox-release-$version"
New-Item -ItemType Directory -Force $dist | Out-Null
& $signtool sign /fd SHA256 /sha1 $cert.Thumbprint $package
if ($LASTEXITCODE -ne 0) { throw 'Package signing failed.' }

Copy-Item $package (Join-Path $dist "${packageName}_${version}_x64.msix") -Force
$dependencyOutput = Join-Path $dist 'Dependencies'
New-Item -ItemType Directory -Force $dependencyOutput | Out-Null
Get-ChildItem -LiteralPath $dependencyOutput -Filter '*.appx' | Remove-Item
$requiredDependencies | Copy-Item -Destination $dependencyOutput -Force
Write-Host "Signed Xbox package: $dist"
