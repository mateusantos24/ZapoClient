using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly:System.Reflection.AssemblyVersion("1.2.0.0")]
[assembly:System.Reflection.AssemblyCompany("Rei Ayanami")]
class ZapoWindow:Form {
 [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
 static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int size);
 protected override void OnHandleCreated(EventArgs e){
  base.OnHandleCreated(e);
  int dark=1;
  DwmSetWindowAttribute(Handle,20,ref dark,sizeof(int));
 }
 readonly WebView2 browser=new WebView2();
 Process service;
 bool closing;
 bool demo;
 string origin;
 [STAThread] static void Main(string[] args){
  Application.EnableVisualStyles();
  if(Array.IndexOf(args,"--demo")<0 && Array.IndexOf(args,"--updated")<0){
   try{
    string root=AppDomain.CurrentDomain.BaseDirectory;
    string store=Environment.GetEnvironmentVariable("ZAPO_DESKTOP_STORE")??Path.Combine(root,"store");
    string updates=Path.Combine(store,"updates");
    if(Directory.Exists(updates)){
     var probe=new ProcessStartInfo(Path.Combine(root,"node.exe"),"panel/lib/updater.mjs --activate"){
       WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true
     };
     probe.EnvironmentVariables["ZAPO_DESKTOP_STORE"]=store;
     using(var proc=Process.Start(probe)){
      var read=proc.StandardOutput.ReadToEndAsync();
      if(File.Exists(Path.Combine(updates,"pending.json"))){
       using(var wait=new Form{Text="Atualizando ZapoClient",StartPosition=FormStartPosition.CenterScreen,Width=400,Height=125,ControlBox=false,BackColor=System.Drawing.Color.FromArgb(20,24,27)}){
        wait.Controls.Add(new Label{Text="Verificando e instalando a atualização…",ForeColor=System.Drawing.Color.White,Left=24,Top=18,Width=350});
        wait.Controls.Add(new ProgressBar{Style=ProgressBarStyle.Marquee,Left=24,Top=50,Width=336,Height=9});
        wait.Show();
        while(!proc.WaitForExit(60))Application.DoEvents();
       }
      }else proc.WaitForExit();
      string version=read.Result.Trim();
      if(proc.ExitCode==0&&System.Text.RegularExpressions.Regex.IsMatch(version,@"^\d+\.\d+\.\d+$")){
       string dir=Path.Combine(updates,version,"ZapoClient");
       var launch=new ProcessStartInfo(Path.Combine(dir,"ZapoClient.exe"),"--updated"){WorkingDirectory=dir,UseShellExecute=false};
       launch.EnvironmentVariables["ZAPO_DESKTOP_STORE"]=store;
       launch.EnvironmentVariables["ZAPO_CONFIG_DIR"]=Path.Combine(root,"bot");
       Process.Start(launch);return;
      }
     }
    }
   }catch(Exception){MessageBox.Show("Atualização indisponível. Abrindo a versão original.","ZapoClient");}
  }
  Application.Run(new ZapoWindow(Array.IndexOf(args,"--demo")>=0));
 }
 static void RememberWindow(Form form,string store){
  string file=Path.Combine(store,"window-state.txt");
  bool maximized=false;
  var normal=form.Bounds;
  try{
   var parts=File.ReadAllText(file).Split(',');
   if(parts.Length==5){
    int x=int.Parse(parts[0]),y=int.Parse(parts[1]),w=int.Parse(parts[2]),h=int.Parse(parts[3]);
    if(w>0&&h>0&&w<100000&&h<100000&&Math.Abs((long)x)<100000&&Math.Abs((long)y)<100000){
     var area=Screen.FromRectangle(new System.Drawing.Rectangle(x,y,w,h)).WorkingArea;
     w=Math.Min(area.Width,Math.Max(480,w));h=Math.Min(area.Height,Math.Max(360,h));
     normal=new System.Drawing.Rectangle(Math.Max(area.Left,Math.Min(x,area.Right-w)),Math.Max(area.Top,Math.Min(y,area.Bottom-h)),w,h);
     form.StartPosition=FormStartPosition.Manual;
     form.Bounds=normal;
     maximized=parts[4]=="1";
     if(maximized)form.WindowState=FormWindowState.Maximized;
    }
   }
  }catch(IOException){}catch(UnauthorizedAccessException){}catch(FormatException){}catch(OverflowException){}
  var timer=new Timer{Interval=400};
  Action save=()=>{
   timer.Stop();
   try{
    Directory.CreateDirectory(store);
    File.WriteAllText(file,string.Join(",",normal.X,normal.Y,normal.Width,normal.Height,maximized?1:0));
   }catch(IOException){}catch(UnauthorizedAccessException){}
  };
  Action capture=()=>{
   if(form.WindowState==FormWindowState.Minimized)return;
   maximized=form.WindowState==FormWindowState.Maximized;
   if(!maximized)normal=form.Bounds;
   else if(form.RestoreBounds.Width>0&&form.RestoreBounds.Height>0)normal=form.RestoreBounds;
   timer.Stop();timer.Start();
  };
  timer.Tick+=(s,e)=>save();
  form.Shown+=(s,e)=>{
   capture();
   form.Resize+=(sender,args)=>capture();
   form.ResizeEnd+=(sender,args)=>capture();
  };
  form.FormClosing+=(s,e)=>{capture();save();};
  form.FormClosed+=(s,e)=>timer.Dispose();
 }
 ZapoWindow(bool preview){
  Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  demo=preview; Text="ZapoClient"; Width=1240;Height=820;
  StartPosition=FormStartPosition.CenterScreen;
  BackColor=System.Drawing.Color.FromArgb(20,22,23);
  browser.Dock=DockStyle.Fill;browser.DefaultBackgroundColor=BackColor;Controls.Add(browser);
  if(!demo)RememberWindow(this,Environment.GetEnvironmentVariable("ZAPO_DESKTOP_STORE")??Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"store"));
  Shown+=Start;
  FormClosing+=(s,e)=>{closing=true;};
  FormClosed+=(s,e)=>{
    if(service!=null)try{
      service.StandardInput.Close();
      if(!service.WaitForExit(6000))service.Kill();
    }catch{}
  };
 }
 async void Start(object sender,EventArgs args){
  try{
   string root=AppDomain.CurrentDomain.BaseDirectory;
   string store=Environment.GetEnvironmentVariable("ZAPO_DESKTOP_STORE")??Path.Combine(root,"store");
   var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(store,"WebView2"));
   await browser.EnsureCoreWebView2Async(env);
   var core=browser.CoreWebView2;
   core.Settings.IsStatusBarEnabled=false;
   core.WebMessageReceived+=(s,e)=>{
     if(origin==null||e.Source!=origin+"/")return;
     string command=e.WebMessageAsJson;
     if((demo||command!="\"startup\"")&&command!="\"startup-state\"")return;
     try{
       string config=Environment.GetEnvironmentVariable("ZAPO_CONFIG_DIR");
       string exe=String.IsNullOrEmpty(config)?Application.ExecutablePath:Path.Combine(Path.GetDirectoryName(config),"ZapoClient.exe");
       const string run=@"Software\Microsoft\Windows\CurrentVersion\Run";
       using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(run)){
         bool enabled=key!=null&&key.GetValue("ZapoClient")!=null;
         if(command=="\"startup\""&&MessageBox.Show(this,enabled?"Desativar a inicialização com o Windows?":"Iniciar o ZapoClient ao entrar no Windows?","ZapoClient",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes){
           using(var writable=Microsoft.Win32.Registry.CurrentUser.CreateSubKey(run)){
             if(enabled)writable.DeleteValue("ZapoClient",false);
             else writable.SetValue("ZapoClient","\""+exe+"\"");
             enabled=writable.GetValue("ZapoClient")!=null;
           }
         }
         core.PostWebMessageAsString(enabled?"startup-on":"startup-off");
       }
     }catch(Exception){core.PostWebMessageAsString("startup-error");}
   };
   core.Settings.AreDevToolsEnabled=demo;
   core.NavigationStarting+=(s,e)=>{if(origin==null||!e.Uri.StartsWith(origin+"/",StringComparison.Ordinal))e.Cancel=true;};
   core.NewWindowRequested+=(s,e)=>{
     e.Handled=true;
     Uri u;
     if(Uri.TryCreate(e.Uri,UriKind.Absolute,out u)&&(u.Scheme=="https"||u.Scheme=="http"))
       Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true});
   };
   if(demo && Array.IndexOf(Environment.GetCommandLineArgs(),"--smoke")>=0){
    core.NavigationCompleted+=async (s,e)=>{
     await System.Threading.Tasks.Task.Delay(2200);
     await core.ExecuteScriptAsync("document.getElementById('stickers').click()");
     await core.ExecuteScriptAsync("document.fonts.load('25px ZapoEmoji','😀')");
     await System.Threading.Tasks.Task.Delay(2200);
     string result=await core.ExecuteScriptAsync(@"(()=>{
      const q=document.querySelector('.emojiSearch input');
      if(!q)return 'missing';
      q.value='coração';q.oninput();
      const count=document.querySelectorAll('.emojiScroll button').length;
      const font=document.fonts.check('25px ZapoEmoji');
      document.querySelector('.emojiScroll button').click();
      return [count,font,getComputedStyle(document.querySelector('.emojiScroll button')).fontFamily,document.getElementById('write').value.length,!!document.getElementById('historyBoot')];
     })()");
     File.WriteAllText(Path.Combine(store,"smoke.log"),result);
     var ui=await core.ExecuteScriptAsync(@"(()=>{
       try{
         const settings=toolDialog('Test');startupSwitch(settings);settings.append(disconnectButton(document.createElement('p')));const changes=showChangelog('1.2.8');const versions=changes.querySelectorAll('article').length;changes.close();
         const dt=new DataTransfer()
         dt.items.add(new File(['x'],'demo.png',{type:'image/png'}))
         document.getElementById('write').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))
         const caption=document.querySelector('#shareFields textarea')
         if(caption)caption.value='linha um\nlinha dois'
         const box=document.createElement('div')
         displayMedia(box,{photo:{pack:true,name:'Demo',count:9}},{})
         return [box.querySelector('button').textContent,versions,!!caption,caption?.value.split('\n').length,!!document.getElementById('directSend'),typeof loadRoster,typeof linkedText,typeof resumeStory,typeof manageAccounts,document.getElementById('sessionChoice').options[document.getElementById('sessionChoice').length-1].text]
       }catch(e){return e.message}
     })()");
     await System.Threading.Tasks.Task.Delay(500);
     var state=await core.ExecuteScriptAsync("document.querySelector('.startupToggle')?.textContent");
     await core.ExecuteScriptAsync(@"(()=>{
       const original=window.fetch,item={jid:'123@newsletter',name:'Canal teste',role:'SUBSCRIBER',count:570,invite:'abcdefgh'}
       window.fetch=(url,opts)=>{
         if(url!=='./channels')return original(url,opts)
         const {action}=JSON.parse(opts.body)
         return Promise.resolve(Response.json(action==='list'?{items:[item],rev:1}:action==='info'?item:{posts:Array.from({length:18},(_,i)=>({id:i+1,t:Date.now(),text:'Teste '+i,reactions:[['👍',2]]}))}))
       }
       document.dispatchEvent(new CustomEvent('show-channel',{detail:item}))
     })()");
     await System.Threading.Tasks.Task.Delay(600);
     await core.ExecuteScriptAsync("confirmDisconnect('Teste').then(value=>window.cancelledTest=value===false);document.querySelector('.disconnectPrompt button:last-child').click()");
     await System.Threading.Tasks.Task.Delay(150);
     var channels=await core.ExecuteScriptAsync(@"(()=>{
       const d=document.querySelector('.chPage'),feed=d.querySelector('.chFeed')
       d.querySelector('.chTop [title=Pesquisar]').click()
       const q=d.querySelector('.chQuery'),count=feed.querySelectorAll('.chPost').length
       q.value='Teste 17';q.dispatchEvent(new Event('input'))
       return [window.cancelledTest,count,feed.querySelectorAll('.chPost').length,feed.querySelector('.chReact')?.textContent,!q.hidden,!!document.querySelector('#archiveRail svg'),feed.clientHeight,d.querySelector('.chIdentity')?.textContent]
     })()");
     File.WriteAllText(Path.Combine(store,"ui-smoke.log"),ui+" "+state+" "+channels);
     Close();
    };
   }
   var opts=new ProcessStartInfo(Path.Combine(root,"node.exe"),"index.js --desktop"+(demo?" --demo":"")){
    WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
   };
   service=new Process{StartInfo=opts,EnableRaisingEvents=true};
   service.OutputDataReceived+=(s,e)=>{
     if(e.Data==null||!e.Data.StartsWith("ZAPO_READY ")||closing)return;
     int port;if(!int.TryParse(e.Data.Substring(11),out port))return;
     BeginInvoke((Action)(()=>{origin="http://127.0.0.1:"+port;core.Navigate(origin+"/");}));
   };
   service.Exited+=(s,e)=>{if(!closing)BeginInvoke((Action)(()=>{if(!closing){MessageBox.Show("O serviço local encerrou. Confira se a porta já está em uso.","ZapoClient");Close();}}));};
   service.Start();service.BeginOutputReadLine();service.BeginErrorReadLine();
  }catch(Exception ex){MessageBox.Show(ex.Message,"ZapoClient");Close();}
 }
}
