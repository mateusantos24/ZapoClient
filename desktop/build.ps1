param([switch]$InstallerOnly,[string]$InstallerName='Instalar-ZapoClient.exe')
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$rt="$PSScriptRoot/runtime"
$out="$PWD/dist/ZapoClient"
New-Item -ItemType Directory -Force $rt,$out,"$out/bot" | Out-Null
foreach($item in @(
 @('node.exe','https://nodejs.org/dist/v24.22.3/win-x64/node.exe','86FC4785327DB5F5C7558DC6156C543B433C313E813A222E088086222AB4AFA6'),
 @('sdk.zip','https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg','CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B')
)){
 $file="$rt/"+$item[0]
 if(!(Test-Path $file)){Invoke-WebRequest $item[1] -OutFile $file}
 if((Get-FileHash $file).Hash -ne $item[2]){throw 'Falha de integridade do runtime'}
}
if(!(Test-Path "$rt/node-license.txt")){Invoke-WebRequest https://raw.githubusercontent.com/nodejs/node/v24.22.3/LICENSE -OutFile "$rt/node-license.txt"}
tar -xf "$rt/sdk.zip" -C $rt lib/net462 runtimes/win-x64/native/WebView2Loader.dll LICENSE.txt
Copy-Item "$rt/node.exe","$rt/node-license.txt","$rt/lib/net462/*.dll","$rt/runtimes/win-x64/native/WebView2Loader.dll",index.js,package.json,LICENSE $out -Force
Copy-Item "$rt/LICENSE.txt" "$out/WebView2-LICENSE.txt" -Force
node desktop/sign.mjs --init
if($LASTEXITCODE){throw 'Chave de publicação indisponível'}
$appVersion=(Get-Content package.json -Raw | ConvertFrom-Json).version
if($appVersion -notmatch '^\d+\.\d+\.\d+$'){throw 'Versão inválida'}
foreach($source in 'ZapoClient.cs','Setup.cs'){
  $contents=Get-Content "$PSScriptRoot/$source" -Raw
  ($contents -replace 'AssemblyVersion\("[0-9.]+"\)',('AssemblyVersion("'+$appVersion+'.0")')) | Set-Content "$rt/$source" -Encoding utf8BOM
}
node desktop/icon.mjs
if($LASTEXITCODE){throw "Falha no ícone"}
foreach($folder in 'bot','lib','panel','node_modules'){
 robocopy $folder "$out/$folder" /E /XJ /NFL /NDL /NJH /NJS /NP /XF local.json bot.json *.sqlite* *.log *.test.js *.test.mjs /XD .bin .git | Out-Null
 if($LASTEXITCODE -ge 8){throw "Erro copiando $folder"}
}
$config=Get-Content bot/bot.json -Raw | ConvertFrom-Json
foreach($session in $config.client.sessions.PSObject.Properties.Value){$session.pairingCode='';$session.pairingCustomCode=''}
$config | ConvertTo-Json -Depth 20 | Set-Content "$out/bot/bot.json" -Encoding utf8NoBOM
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe "/win32icon:$PSScriptRoot/zapo.ico" /platform:x64 "/out:$out/ZapoClient.exe" "/reference:$out/Microsoft.Web.WebView2.Core.dll" "/reference:$out/Microsoft.Web.WebView2.WinForms.dll" desktop\runtime\ZapoClient.cs
if($LASTEXITCODE){throw 'Erro de compilação'}
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /reference:Microsoft.VisualBasic.dll /reference:Microsoft.CSharp.dll "/win32icon:$PSScriptRoot/zapo.ico" "/out:$out/RemoveZapo.exe" desktop\RemoveZapo.cs
if($LASTEXITCODE){throw "Falha ao gerar desinstalador"}
Write-Output "$out/ZapoClient.exe"


Copy-Item README.md,CHANGELOG.md $out -Force
tar -a -cf "$PWD/dist/ZapoClient-Windows-x64.zip" --exclude "ZapoClient/store" --exclude "ZapoClient/bot/local.json" -C "$PWD/dist" ZapoClient
if($LASTEXITCODE){throw 'Falha ao compactar'}
node desktop/sign.mjs
if($LASTEXITCODE){throw 'Falha ao assinar atualização'}
if(!$InstallerOnly){
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll "/win32icon:$PSScriptRoot/zapo.ico" "/resource:$PWD/dist/ZapoClient-Windows-x64.zip,app.zip" "/out:$PWD/dist/ZapoClient.exe" desktop\Launcher.cs
if($LASTEXITCODE){throw 'Erro ao gerar EXE único'}
}
& "$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /target:winexe /platform:x64 /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:Microsoft.CSharp.dll "/win32icon:$PSScriptRoot/zapo.ico" "/resource:$PWD/dist/ZapoClient-Windows-x64.zip,app.zip" "/resource:$PWD/LICENSE,license.txt" "/out:$PWD/dist/$InstallerName" desktop\runtime\Setup.cs
if($LASTEXITCODE){throw 'Erro ao gerar instalador'}
