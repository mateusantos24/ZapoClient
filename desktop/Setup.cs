using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Windows.Forms;
using System.Reflection;
using System.Threading.Tasks;
using System.Diagnostics;
[assembly:AssemblyCompany("Rei Ayanami")]
[assembly:AssemblyProduct("ZapoClient")]
[assembly:AssemblyTitle("Instalar ZapoClient")]
[assembly:AssemblyVersion("1.2.0.0")]
class Setup:Form{
 delegate bool WindowVisitor(IntPtr window,IntPtr data);
 [System.Runtime.InteropServices.DllImport("user32.dll")]
 static extern bool EnumWindows(WindowVisitor visitor,IntPtr data);
 [System.Runtime.InteropServices.DllImport("user32.dll")]
 static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
 [System.Runtime.InteropServices.DllImport("user32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
 static extern int GetWindowText(IntPtr window,System.Text.StringBuilder text,int size);
 [System.Runtime.InteropServices.DllImport("user32.dll")]
 static extern bool PostMessage(IntPtr window,uint message,IntPtr w,IntPtr l);
 static void CloseTrayWindow(Process process){
   EnumWindows((window,data)=>{
     uint pid;
     GetWindowThreadProcessId(window,out pid);
     if(pid!=process.Id)return true;
     var title=new System.Text.StringBuilder(128);
     GetWindowText(window,title,title.Capacity);
     if(title.ToString()!="ZapoClient"||process.HasExited)return true;
     return !PostMessage(window,0x0010,IntPtr.Zero,IntPtr.Zero);
   },IntPtr.Zero);
 }
 public static string InstallFolder(string fresh,string target){
   if(!Directory.Exists(target)){Directory.Move(fresh,target);return null;}
   if((!File.Exists(Path.Combine(target,"ZapoClient.exe"))&&!File.Exists(Path.Combine(target,".zapo-preserved")))||!File.Exists(Path.Combine(target,"bot","bot.json")))throw new IOException("Destino alterado.");
   string backup=target+".backup-"+Guid.NewGuid().ToString("N");
   string oldStore=Path.Combine(backup,"store"),newStore=Path.Combine(fresh,"store");
   foreach(string name in new[]{"bot.json","local.json"}){
     string src=Path.Combine(target,"bot",name);
     if(File.Exists(src))File.Copy(src,Path.Combine(fresh,"bot",name),true);
   }
   Directory.Move(target,backup);
   bool moved=false;
   try{
     if(Directory.Exists(oldStore)){Directory.Move(oldStore,newStore);moved=true;}
     Directory.Move(fresh,target);
   }catch{
     if(moved)Directory.Move(newStore,oldStore);
     Directory.Move(backup,target);throw;
   }
   return backup;
 }
 public static void FinishBackup(string target,string backup,bool keep){
   if(keep||backup==null)return;
   string prefix=target+".backup-";
   Guid token;
   if(!backup.StartsWith(prefix,StringComparison.OrdinalIgnoreCase)||!Guid.TryParseExact(backup.Substring(prefix.Length),"N",out token)
     ||Directory.Exists(Path.Combine(backup,"store"))||(File.GetAttributes(backup)&FileAttributes.ReparsePoint)!=0
     ||!File.Exists(Path.Combine(target,"ZapoClient.exe"))||!File.Exists(Path.Combine(backup,"ZapoClient.exe")))
     throw new IOException("Backup preservado por segurança.");
   Directory.Delete(backup,true);
 }
 static string home=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
 static string dest=Path.Combine(home,"ZapoClient");
 static string app=Path.Combine(dest,"ZapoClient.exe");
 static string link=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"ZapoClient.lnk");
 [STAThread] static void Main(){Application.EnableVisualStyles();Application.Run(new Setup());}

 static string ShortcutTarget(){
   try{
     if(File.Exists(link)){
       dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
       return shell.CreateShortcut(link).TargetPath;
     }
   }catch{}
   return null;
 }
 static Version Installed(string dir){
   try{
     if(!File.Exists(Path.Combine(dir,"ZapoClient.exe"))||!File.Exists(Path.Combine(dir,"bot","bot.json"))||!File.Exists(Path.Combine(dir,"panel","lib","app.mjs")))return null;
     Version v;
     var match=System.Text.RegularExpressions.Regex.Match(File.ReadAllText(Path.Combine(dir,"package.json")),"\"version\"\\s*:\\s*\"(\\d+\\.\\d+\\.\\d+)\"");
     if(!Version.TryParse(match.Groups[1].Value,out v))return null;
     string updates=Path.Combine(dir,"store","updates"),pointer=Path.Combine(updates,"current");
     if(File.Exists(pointer)){
       Version active;
       if(Version.TryParse(File.ReadAllText(pointer).Trim(),out active)&&active>v&&File.Exists(Path.Combine(updates,active.ToString(),"ZapoClient","ZapoClient.exe")))return active;
     }
     return v;
   }catch{return null;}
 }
 static System.Collections.Generic.List<Process> RunningCopies(string folder){
   var found=new System.Collections.Generic.List<Process>();
   string main=Path.Combine(folder,"ZapoClient.exe");
   string updates=Path.Combine(folder,"store","updates")+Path.DirectorySeparatorChar;
   foreach(var proc in Process.GetProcessesByName("ZapoClient")){
     try{
       var file=proc.MainModule.FileName;
       if(String.Equals(file,main,StringComparison.OrdinalIgnoreCase)||file.StartsWith(updates,StringComparison.OrdinalIgnoreCase)){
         found.Add(proc);continue;
       }
     }catch(InvalidOperationException){}
     proc.Dispose();
   }
   return found;
 }
 Setup(){
 string shortcutTarget=ShortcutTarget();
 string registered=Microsoft.Win32.Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Uninstall\ZapoClient","InstallLocation",null) as string;
 foreach(string candidate in new[]{Path.GetDirectoryName(shortcutTarget),registered,dest}){
   if(!String.IsNullOrEmpty(candidate)&&Installed(candidate)!=null){dest=candidate;break;}
 }

 Text="Instalar ZapoClient";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
 StartPosition=FormStartPosition.CenterScreen;FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;
 BackColor=Color.FromArgb(20,24,27);ForeColor=Color.White;Font=new Font("Segoe UI",10);ClientSize=new Size(540,492);
 Controls.Add(new PictureBox{Image=Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom,Left=28,Top=24,Width=56,Height=56});
 Controls.Add(new Label{Text="ZapoClient",Font=new Font("Segoe UI",20,FontStyle.Bold),Left=102,Top=16,Width=380,Height=42});
 Controls.Add(new Label{Text="Windows x64   ·   Rei Ayanami   ·   Licença MIT",Left=105,Top=60,Width=410,Height=26,ForeColor=Color.Turquoise});
 var license=new TextBox{Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Vertical,Left=28,Top=102,Width=484,Height=172,BackColor=Color.FromArgb(33,39,42),ForeColor=Color.Gainsboro,BorderStyle=BorderStyle.None,TabStop=false};
 using(var r=new StreamReader(Assembly.GetExecutingAssembly().GetManifestResourceStream("license.txt")))license.Text=r.ReadToEnd().Replace("\r","").Replace("\n","\r\n");
 Controls.Add(license);
 var status=new Label{Text="Pasta de instalação",Left=28,Top=288,Height=22,Width=350};
 var path=new TextBox{Text=dest,Left=28,Top=320,Width=371,BackColor=Color.FromArgb(33,39,42),ForeColor=Color.White,BorderStyle=BorderStyle.FixedSingle};
 var browse=new Button{Text="Procurar…",Left=410,Top=315,Width=102,Height=34,FlatStyle=FlatStyle.Flat};
 var reset=new LinkLabel{Text="Restaurar padrão",Left=377,Top=288,Width=135,Height=22,TextAlign=ContentAlignment.MiddleRight,LinkColor=Color.Turquoise};
 reset.LinkClicked+=(s,e)=>path.Text=Path.Combine(home,"ZapoClient");
 browse.Click+=(s,e)=>{
 using(var picker=new FolderBrowserDialog{Description="Escolha onde criar a pasta ZapoClient",RootFolder=Environment.SpecialFolder.Desktop,ShowNewFolderButton=true}){
 if(Directory.Exists(path.Text))picker.SelectedPath=path.Text;
 if(picker.ShowDialog(this)==DialogResult.OK){
 string folder=picker.SelectedPath;
 path.Text=String.Equals(Path.GetFileName(folder),"ZapoClient",StringComparison.OrdinalIgnoreCase)?folder:Path.Combine(folder,"ZapoClient");
 path.SelectionStart=path.TextLength;path.ScrollToCaret();
 }
 }
 };
 Controls.AddRange(new Control[]{path,browse,reset});
 var check=new CheckBox{Text="Criar atalho na área de trabalho",Checked=true,Left=28,Top=374,Width=440};
 var keep=new CheckBox{Text="Manter backup da versão anterior",Checked=true,Left=28,Top=399,Width=480,Visible=false,ForeColor=Color.Turquoise};
 Controls.Add(keep);
 var go=new Button{Text="Instalar",Left=380,Top=428,Width=132,Height=40,FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(54,220,158),ForeColor=Color.Black};
 var cancel=new Button{Text="Cancelar",Left=245,Top=428,Width=120,Height=40,FlatStyle=FlatStyle.Flat};
 Controls.AddRange(new Control[]{status,check,go,cancel});CancelButton=cancel;
 cancel.Click+=(s,e)=>Close();
 var progress=new ProgressBar{Left=28,Top=398,Width=484,Height=12,Visible=false,Style=ProgressBarStyle.Continuous};
 var detail=new Label{Left=28,Top=368,Width=484,Height=24,Visible=false,ForeColor=Color.Turquoise};
 Controls.AddRange(new Control[]{progress,detail});
 bool done=false;

 var package=new Version(Assembly.GetExecutingAssembly().GetName().Version.ToString(3));
 var poll=new Timer{Interval=1500};
 Action detect=()=>{
   if(done||!path.Enabled)return;
   string folder=Environment.ExpandEnvironmentVariables(path.Text.Trim().Trim('"')).TrimEnd('\\');
   go.Enabled=false;
   try{
     if(!System.Text.RegularExpressions.Regex.IsMatch(folder,@"^[a-zA-Z]:[\\/]"))throw new IOException();
     folder=Path.GetFullPath(folder);
     var installed=Installed(folder);
     bool restore=installed==null&&File.Exists(Path.Combine(folder,".zapo-preserved"));
     bool invalid=File.Exists(folder)||Directory.Exists(folder)&&installed==null&&!restore;
     bool same=String.Equals(shortcutTarget,Path.Combine(folder,"ZapoClient.exe"),StringComparison.OrdinalIgnoreCase);
     check.Enabled=!File.Exists(link);
     check.Text=check.Enabled?"Criar atalho na área de trabalho":same?"Atalho existente · será mantido":"Atalho existente em outra pasta · será mantido";
     keep.Visible=installed!=null&&installed<=package;
     go.Text=installed==null?"Instalar":installed<package?"Atualizar":installed==package?"Reinstalar":"Mais recente";
     status.Text=invalid?"Escolha outra pasta":installed!=null?"ZapoClient "+installed+"  →  "+package:restore?"Reinstalar mantendo dados locais":"Nova instalação · "+package;
     go.Enabled=!invalid&&(installed==null||installed<=package);
     Text=go.Text+" ZapoClient";
   }catch{keep.Visible=false;status.Text="Confira a pasta de instalação";}
 };
 poll.Tick+=(s,e)=>detect();
 path.TextChanged+=(s,e)=>detect();
 FormClosed+=(s,e)=>poll.Dispose();
 detect();poll.Start();
 long total=0;
 Action<int,long> report=(percent,bytes)=>{
   progress.Value=percent;
   detail.Text=String.Format("{0}%   ·   {1:N1} MB de {2:N1} MB",percent,bytes/1000000.0,total/1000000.0);
 };
 go.Click+=async(s,e)=>{
 if(done){Process.Start(new ProcessStartInfo(app){WorkingDirectory=dest});Close();return;}
 detect();if(!go.Enabled)return;
 try{
 string target=Environment.ExpandEnvironmentVariables(path.Text.Trim().Trim('"'));
 if(!System.Text.RegularExpressions.Regex.IsMatch(target,@"^[a-zA-Z]:[\\/]"))throw new IOException(@"Informe um caminho completo, como D:\Apps\ZapoClient.");
 dest=Path.GetFullPath(target).TrimEnd(Path.DirectorySeparatorChar);
 if(Directory.Exists(dest)){
   if((!File.Exists(Path.Combine(dest,".zapo-preserved"))&&(!File.Exists(Path.Combine(dest,"ZapoClient.exe"))||
      !File.Exists(Path.Combine(dest,"panel","lib","app.mjs"))))||!File.Exists(Path.Combine(dest,"bot","bot.json"))||(File.GetAttributes(dest)&FileAttributes.ReparsePoint)!=0)
      throw new IOException("Escolha uma pasta nova ou uma instalação do ZapoClient.");
   var running=RunningCopies(dest);
   detect();
   try{
     string prompt=running.Count>0?"Fechar o ZapoClient e continuar a atualização?\n\nConclua os envios em andamento antes de continuar. Se escolher Não, o aplicativo ficará aberto.":go.Text+" nesta pasta?";
     if(MessageBox.Show(this,prompt+"\n\nO histórico e as configurações serão mantidos."+(keep.Visible?(keep.Checked?" A versão anterior ficará em uma pasta de backup.":" A cópia temporária da versão anterior será apagada após a atualização. Backups antigos serão mantidos."):""),"ZapoClient",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
     if(running.Count>0){
       Enabled=false;
       status.Text="Aguardando o ZapoClient fechar…";
       try{
         foreach(var process in running){
           if(!process.HasExited&&!process.CloseMainWindow())CloseTrayWindow(process);
         }
         await Task.Run(()=>{
           foreach(var process in running)if(!process.WaitForExit(15000))throw new IOException("O ZapoClient continua aberto. Feche-o e tente novamente. Nenhum arquivo foi substituído.");
         });
       }finally{Enabled=true;detect();}
     }
   }finally{foreach(var process in running)process.Dispose();}
 }
 if(dest.Length<4||File.Exists(dest))throw new IOException("Escolha uma nova pasta para o ZapoClient. Nenhum arquivo será substituído.");
 path.Text=dest;app=Path.Combine(dest,"ZapoClient.exe");
 }catch(Exception err){MessageBox.Show(this,err.Message,"Pasta de instalação");return;}
 path.Enabled=browse.Enabled=reset.Enabled=false;
 go.Enabled=cancel.Enabled=check.Enabled=ControlBox=false;status.Text="Extraindo arquivos…";
 bool saveBackup=!keep.Visible||keep.Checked;
 string previous=null;
 keep.Visible=check.Visible=reset.Visible=false;progress.Visible=detail.Visible=true;
 total=0;report(0,0);go.Text="Instalando…";
 try{
 string temp=Path.Combine(Path.GetDirectoryName(dest),"ZapoSetup-"+Guid.NewGuid().ToString("N"));
 await Task.Run(()=>{
 using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
 using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
 foreach(var entry in zip.Entries)total+=entry.Length;
 if(total<=0)throw new InvalidDataException("Pacote vazio.");
 long copied=0;
 int last=-1;
 var buffer=new byte[131072];
 string prefix=Path.GetFullPath(temp)+Path.DirectorySeparatorChar;
 foreach(var entry in zip.Entries){
   string file=Path.GetFullPath(Path.Combine(temp,entry.FullName));
   if(!file.StartsWith(prefix,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("Caminho inválido.");
   if(entry.Name.Length==0){Directory.CreateDirectory(file);continue;}
   Directory.CreateDirectory(Path.GetDirectoryName(file));
   using(var input=entry.Open())
   using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
     int count;
     while((count=input.Read(buffer,0,buffer.Length))>0){
       output.Write(buffer,0,count);
       copied+=count;
       int percent=(int)Math.Min(99,copied*100/total);
       if(percent!=last){last=percent;Invoke(report,percent,copied);}
     }
     if(output.Length!=entry.Length)throw new InvalidDataException("Arquivo incompleto.");
   }
 }
 if(copied!=total||!File.Exists(Path.Combine(temp,"ZapoClient","ZapoClient.exe")))throw new InvalidDataException("Instalação incompleta.");
 Invoke(new Action(()=>status.Text="Finalizando instalação…"));
 }
 var reopened=RunningCopies(dest);
 if(reopened.Count>0){
   foreach(var proc in reopened)proc.Dispose();
   throw new IOException("O ZapoClient foi aberto novamente. Feche-o e tente atualizar.");
 }
 previous=InstallFolder(Path.Combine(temp,"ZapoClient"),dest);
 Directory.Delete(temp);
 });
 done=true;go.Text="Abrir";cancel.Text="Fechar";status.Text="ZapoClient instalado com sucesso.";
 string maintenance=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ZapoClient-Maintenance");
 Directory.CreateDirectory(maintenance);
 string remove=Path.Combine(maintenance,"RemoveZapo.exe");
 File.Copy(Path.Combine(dest,"RemoveZapo.exe"),remove,true);
 using(var entry=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\ZapoClient")){
   entry.SetValue("DisplayName","ZapoClient");
   entry.SetValue("DisplayIcon",app);
   entry.SetValue("DisplayVersion",Assembly.GetExecutingAssembly().GetName().Version.ToString(3));
   entry.SetValue("Publisher","Rei Ayanami");
   entry.SetValue("InstallLocation",dest);
   entry.SetValue("UninstallString","\""+remove+"\"");
   entry.SetValue("NoModify",1);entry.SetValue("NoRepair",1);
 }
 if(check.Checked&&!File.Exists(link)){
 dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
 dynamic shortcut=shell.CreateShortcut(link);shortcut.TargetPath=app;shortcut.WorkingDirectory=dest;shortcut.IconLocation=app+",0";shortcut.Save();
 }
 try{await Task.Run(()=>FinishBackup(dest,previous,saveBackup));}
 catch{MessageBox.Show(this,"Atualização concluída. Confira a cópia anterior em "+previous,"ZapoClient");}
 }catch(Exception ex){MessageBox.Show(ex.Message,"ZapoClient");if(!done)status.Text="Pasta de instalação";}
 finally{
 if(done){report(100,total);}
 else{check.Visible=reset.Visible=true;progress.Visible=detail.Visible=false;go.Text="Instalar";}
 path.Enabled=browse.Enabled=reset.Enabled=!done;go.Enabled=cancel.Enabled=ControlBox=true;detect();}
 };
 }
}
