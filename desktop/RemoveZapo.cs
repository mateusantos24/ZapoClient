using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.VisualBasic.FileIO;
class RemoveZapo {
 const string path=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\ZapoClient";
 [STAThread] static void Main(){
  Application.EnableVisualStyles();
  try{
   string dir;
   using(var key=Registry.CurrentUser.OpenSubKey(path)){
    if(key==null)return;
    dir=Path.GetFullPath((string)key.GetValue("InstallLocation"));
   }
   string exe=Path.Combine(dir,"ZapoClient.exe");
   if(dir.Length<5||!File.Exists(exe)||!File.Exists(Path.Combine(dir,"panel","lib","app.mjs"))||
      !File.Exists(Path.Combine(dir,"bot","bot.json"))||(File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)
      throw new IOException("Instalação não reconhecida.");
   if(Process.GetProcessesByName("ZapoClient").Length>0)throw new IOException("Feche o ZapoClient primeiro.");
   var choice=MessageBox.Show("Desinstalar de "+dir+"?\n\nSim — manter sessões, histórico e configurações nesta pasta.\nNão — mover também os dados locais para a Lixeira.\nCancelar — sair sem alterações.\n\nPara desvincular a conta, use Dispositivos conectados no celular.","Manter dados do ZapoClient?",MessageBoxButtons.YesNoCancel,MessageBoxIcon.Question,MessageBoxDefaultButton.Button3);
   if(choice==DialogResult.Cancel)return;
   bool purge=choice==DialogResult.No;
   if(purge&&MessageBox.Show("Remover também os dados locais de todas as sessões desta instalação?","Confirmar limpeza",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
   string dest=dir+".remover-"+Guid.NewGuid().ToString("N");
   Directory.CreateDirectory(dest);
   try{
    foreach(string name in new[]{"panel","lib","node_modules","bot","store","index.js","LICENSE","Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","Microsoft.Web.WebView2.Wpf.dll","node-license.txt","node.exe","package.json","README.md","WebView2-LICENSE.txt","WebView2Loader.dll","ZapoClient.exe","RemoveZapo.exe"}){
     if(name=="store"&&!purge)continue;
     string source=Path.Combine(dir,name),target=Path.Combine(dest,name);
     if(Directory.Exists(source)){
      if((File.GetAttributes(source)&FileAttributes.ReparsePoint)!=0)throw new IOException("Pasta redirecionada: "+name);
      Directory.Move(source,target);
     }else if(File.Exists(source))File.Move(source,target);
    }
    if(!purge){
     Directory.CreateDirectory(Path.Combine(dir,"bot"));
     foreach(var name in new[]{"bot.json","local.json"}){
      string src=Path.Combine(dest,"bot",name);
      if(File.Exists(src))File.Copy(src,Path.Combine(dir,"bot",name));
     }
     File.WriteAllText(Path.Combine(dir,".zapo-preserved"),"ZapoClient");
    }
   }catch{
    foreach(string src in Directory.GetFileSystemEntries(dest)){
     string dst=Path.Combine(dir,Path.GetFileName(src));
     if(File.Exists(src))File.Move(src,dst);
     else if(!Directory.Exists(dst))Directory.Move(src,dst);
     else if(Path.GetFileName(src)=="bot"){
      foreach(string file in Directory.GetFiles(src)){
       string original=Path.Combine(dst,Path.GetFileName(file));
       if(!File.Exists(original))File.Move(file,original);
      }
     }
    }
    throw;
   }
   using(var run=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run",true)){
    if(run!=null&&(string)run.GetValue("ZapoClient")=="\""+exe+"\"")run.DeleteValue("ZapoClient",false);
   }
   string link=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"ZapoClient.lnk");
   if(File.Exists(link)){
    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
    if(String.Equals((string)shell.CreateShortcut(link).TargetPath,exe,StringComparison.OrdinalIgnoreCase))File.Delete(link);
   }
   Registry.CurrentUser.DeleteSubKey(path,false);
   FileSystem.DeleteDirectory(dest,UIOption.OnlyErrorDialogs,RecycleOption.SendToRecycleBin);
   if(Directory.GetFileSystemEntries(dir).Length==0)Directory.Delete(dir);
   MessageBox.Show(purge?"ZapoClient removido.":"Dados preservados em "+dir,"ZapoClient");
  }catch(Exception e){MessageBox.Show(e.Message,"ZapoClient");}
 }
}
