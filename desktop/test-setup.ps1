$ErrorActionPreference='Stop'
$source=Get-Content "$PSScriptRoot/Setup.cs" -Raw
$method=[regex]::Match($source,'(?s)public static string InstallFolder.*?public static void FinishBackup.*?\r?\n \}').Value
Add-Type -TypeDefinition ("using System;using System.IO;public class UpgradeFixture{"+$method+"}")
$root=Join-Path ([IO.Path]::GetTempPath()) ("ZapoFixture-"+[guid]::NewGuid().ToString('N'))
foreach($keep in @($true,$false)){
foreach($fail in @($true,$false)){
 $old="$root/$keep/$fail/old"
 $new="$root/$keep/$fail/new"
 foreach($dir in @("$old/bot","$new/bot","$old/store/WebView2")){[IO.Directory]::CreateDirectory($dir)|Out-Null}
 Set-Content "$old/ZapoClient.exe" old
 Set-Content "$new/ZapoClient.exe" new
 Set-Content "$old/bot/bot.json" config
 Set-Content "$old/bot/local.json" local
 Set-Content "$old/store/WebView2/preferences" preferences
 Set-Content "$old/store/state.sqlite" history
 if($fail){[IO.Directory]::CreateDirectory("$new/store")|Out-Null}
 $failed=$false
 try{$backup=[UpgradeFixture]::InstallFolder($new,$old)}catch{$failed=$true}
 if($failed -ne $fail){throw 'Falha inesperada'}
 $version=if($fail){'old'}else{'new'}
 if((Get-Content "$old/ZapoClient.exe") -ne $version -or (Get-Content "$old/bot/bot.json") -ne 'config' -or (Get-Content "$old/bot/local.json") -ne 'local' -or (Get-Content "$old/store/WebView2/preferences") -ne 'preferences' -or (Get-Content "$old/store/state.sqlite") -ne 'history'){throw 'Conteúdo alterado'}
 if(!$fail){
   [UpgradeFixture]::FinishBackup($old,$backup,$keep)
   if((Test-Path -LiteralPath $backup) -ne $keep -or (Get-Content "$old/store/state.sqlite") -ne 'history'){throw 'Backup incorreto'}
 }
}
}
if((Resolve-Path -LiteralPath $root).Path -eq $root -and (Split-Path $root -Leaf) -match '^ZapoFixture-[0-9a-f]{32}$'){Remove-Item -LiteralPath $root -Recurse -Force}
'OK instalação e reversão'
