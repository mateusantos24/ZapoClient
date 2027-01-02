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
 readonly ContextMenuStrip trayMenu=new ContextMenuStrip();
 NotifyIcon tray;
 FormWindowState previousState=FormWindowState.Normal;
 void ToggleWindow(){
  if(closing||IsDisposed||!Enabled)return;
  if(Visible&&WindowState!=FormWindowState.Minimized){Hide();return;}
  if(WindowState==FormWindowState.Minimized)WindowState=previousState;
  Show();Activate();browser.Focus();
 }
 void ConfigureTray(){
  previousState=WindowState;
  Resize+=(s,e)=>{if(WindowState!=FormWindowState.Minimized)previousState=WindowState;};
  trayMenu.Items.Add("Mostrar/Ocultar janela",null,(s,e)=>ToggleWindow());
  trayMenu.Items.Add("Sair",null,(s,e)=>{if(!closing&&Enabled)Close();});
  tray=new NotifyIcon{Text="ZapoClient",Icon=Icon,ContextMenuStrip=trayMenu};
  tray.MouseClick+=(s,e)=>{if(e.Button==MouseButtons.Left)ToggleWindow();};
  Shown+=(s,e)=>tray.Visible=true;
  FormClosed+=(s,e)=>{tray.Visible=false;tray.Dispose();trayMenu.Dispose();};
 }
 ZapoWindow(bool preview){
  Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  demo=preview; Text="ZapoClient"; Width=1240;Height=820;
  StartPosition=FormStartPosition.CenterScreen;
  BackColor=System.Drawing.Color.FromArgb(20,22,23);
  browser.Dock=DockStyle.Fill;browser.DefaultBackgroundColor=BackColor;Controls.Add(browser);
  if(!demo)RememberWindow(this,Environment.GetEnvironmentVariable("ZAPO_DESKTOP_STORE")??Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"store"));
  ConfigureTray();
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
   string zoomFile=Path.Combine(store,demo?"demo-zoom.txt":"zoom.txt");
   var culture=System.Globalization.CultureInfo.InvariantCulture;
   double zoom=1;
   bool hasZoom=false,ready=false;
   try{
    double value;
    if(double.TryParse(File.ReadAllText(zoomFile),System.Globalization.NumberStyles.Float,culture,out value)&&value>=0.25&&value<=5){
     zoom=value;hasZoom=true;browser.ZoomFactor=zoom;
    }
   }catch(IOException){}catch(UnauthorizedAccessException){}
   Action saveZoom=()=>{
    if(!ready||browser.IsDisposed)return;
    double value=browser.ZoomFactor;
    if(!(value>=0.25&&value<=5))return;
    try{
     File.WriteAllText(zoomFile,value.ToString("R",culture));
     zoom=value;hasZoom=true;
    }catch(IOException){}catch(UnauthorizedAccessException){}
   };
   core.NavigationStarting+=(s,e)=>{ready=false;};
   core.NavigationCompleted+=(s,e)=>{
    if(!e.IsSuccess||origin==null||core.Source!=origin+"/")return;
    if(hasZoom)browser.ZoomFactor=zoom;
    ready=true;
   };
   browser.ZoomFactorChanged+=(s,e)=>saveZoom();
   FormClosing+=(s,e)=>saveZoom();
   core.WebMessageReceived+=(s,e)=>{
     if(origin==null||!e.Source.StartsWith(origin+"/",StringComparison.Ordinal))return;
     string page=e.Source.Substring(origin.Length);
     if(page!="/"&&!System.Text.RegularExpressions.Regex.IsMatch(page,@"^/\?session=[a-z][a-z0-9_-]{0,31}$"))return;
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
     await core.ExecuteScriptAsync("chooseAccount()");
     await System.Threading.Tasks.Task.Delay(500);
     var picker=await core.ExecuteScriptAsync(@"(()=>{const p=document.querySelector('.accountPicker[open]');const result=[sessions.id,p.querySelectorAll('.accountCard').length,p.querySelector('[aria-current=true]').textContent,p.querySelector('p').textContent];p.close();return result})()");
     File.WriteAllText(Path.Combine(store,"picker-smoke.log"),picker);
     var batch=await core.ExecuteScriptAsync(@"(async()=>{
       const file=new File(['test'],'a.png',{type:'image/png'})
       postStory({name:'Demo',to:'demo'})
       const d=document.querySelector('.stEditor'),t=d.querySelector('textarea'),dt=new DataTransfer()
       dt.items.add(file);dt.items.add(new File(['b'],'b.png',{type:'image/png'}))
       d.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt}))
       await new Promise(done=>setTimeout(done,80))
       t.value='segunda';t.dispatchEvent(new Event('input'))
       const strip=t.nextElementSibling
       strip.children[0].click();const empty=t.value===''
       strip.children[1].click();const preserved=t.value==='segunda'
       strip.querySelector('[title*=Remover]').click()
       const left=strip.querySelectorAll('img').length
       d.close();zapoUsage.report()
       const report=document.querySelector('dialog.toolPanel[open]')
       const usage=report?.textContent.includes('Tela ativa')
       report?.close()
       window.batchSmoke=[empty,preserved,left,usage]
     })()");
     await System.Threading.Tasks.Task.Delay(450);
     File.WriteAllText(Path.Combine(store,"batch-smoke.log"),await core.ExecuteScriptAsync("window.batchSmoke"));
     File.WriteAllText(Path.Combine(store,"zoom-smoke.log"),browser.ZoomFactor.ToString("R",culture));
     if(Array.IndexOf(Environment.GetCommandLineArgs(),"--test-zoom")>=0)browser.ZoomFactor=0.9;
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
     await core.ExecuteScriptAsync("antiDeletedPanel()");
     await System.Threading.Tasks.Task.Delay(650);
     var anti=await core.ExecuteScriptAsync(@"(()=>{
       const panel=document.querySelector('dialog.adPanel')
       if(!panel)return 'missing'
       const risk=panel.querySelector('.adRisk button')
       if(!risk){const error=panel.innerText;panel.close();return error}
       risk.click()
       const remove=document.querySelector('.adRemove'),confirm=remove.closest('dialog'),locked=remove.disabled
       confirm.querySelector('input').click()
       const checks=[panel.querySelectorAll('input').length,locked,!remove.disabled,panel.querySelector('progress').max]
       confirm.close();panel.close();return checks
     })()");
     File.WriteAllText(Path.Combine(store,"anti-smoke.log"),anti);
     var communityUi=await core.ExecuteScriptAsync(@"(()=>{
       const to='1234567890123@g.us'
       try{
         upsert({to,name:'Teste',community:{parent:'1234567890124@g.us',announcement:true},archived:true,preview:'Reação a uma mensagem'})
         el('communities').click()
         const row=document.querySelector('.communityRow')
         const checks=[row.innerText.includes('Avisos'),row.innerText.includes('Arquivada'),row.innerText.includes('Reação'),getComputedStyle(row.querySelector('b')).fontSize,row.scrollWidth<=row.clientWidth,!!row.closest('#sidebar')]
         checks.push(Math.round(row.getBoundingClientRect().left-el('sidebar').getBoundingClientRect().left))
         communityPanel.close()
         const sheet=toolDialog('Respostas');sheet.classList.add('replySheet')
         const inputBar=make('div','replyInput'),field=make('textarea','expand');field.rows=1
         inputBar.append(field);sheet.append(inputBar);checks.push(field.offsetHeight);sheet.close()
         openNewChat('community')
         const dialog=document.querySelector('dialog.ncCommunity')
         checks.push(!!dialog.querySelector('.ncArt svg'))
         dialog.querySelector('.ncNext').click()
         checks.push(dialog.querySelectorAll('.ncField').length)
         dialog.close()
         checks.push(sortedStoryActivity([{t:9},{t:3,emoji:'💚'},{t:7,emoji:'👍'},{t:11,a:'self'}],'status@broadcast').map(x=>x.t))
         const test=make('div',''),draft=make('textarea','')
         draft.value='teste';test.append(draft)
         const replies=make('div','threadList');test.append(replies)
         const sample={mine:true,text:'Oi',ts:Date.now()}
         drawReplies(replies,[sample],{})
         drawReplies(replies,[sample,sample],{})
         checks.push(replies.querySelectorAll('.replyItem').length,draft.value)
         taskToast('Conversa fixada.')
         checks.push(el('taskStatus').textContent)
         return checks
       }finally{contacts.delete(to)}
     })()");
     await System.Threading.Tasks.Task.Delay(3200);
     File.WriteAllText(Path.Combine(store,"community-smoke.log"),communityUi+" "+await core.ExecuteScriptAsync("el('taskStatus').textContent"));
     await core.ExecuteScriptAsync(@"(()=>{
       const group={to:'123450@g.us',group:true,roster:{at:Date.now(),members:[{id:'123@lid',name:'Ana'},{id:'456@lid',name:'Bia'},{id:'789@lid',name:'Eu',me:true}]}}
       const people=[{id:'123@lid',delivered:1000},{id:'456@lid',read:3000}]
       showReceipts(group,{id:'demo',ts:Date.now(),text:'Teste'},make('div',''),async()=>people)
       window.demoRead=()=>{people[0].read=5000;el('receiptPanel').onReceipts(777)}
     })()");
     await System.Threading.Tasks.Task.Delay(180);
     var receiptUi=await core.ExecuteScriptAsync(@"(()=>{
       const p=el('receiptPanel')
       const summary=[p.querySelectorAll('.line').length,p.innerText.includes('Lida por · 1'),p.innerText.includes('Entregue para · 1'),getComputedStyle(p,'::backdrop').backgroundColor]
       window.demoRead();return summary
     })()");
     await System.Threading.Tasks.Task.Delay(250);
     var receiptUpdate=await core.ExecuteScriptAsync(@"(()=>{const p=el('receiptPanel'),ok=p.innerText.includes('Lida por · 2')&&p.innerText.includes('0 restantes');p.close();return ok})()");
     File.WriteAllText(Path.Combine(store,"receipt-smoke.log"),receiptUi+" "+receiptUpdate);
     var networkUi=await core.ExecuteScriptAsync(@"(()=>{
       network('');network('bot')
       const button=el('trySync'),banner=el('networkAlert')
       const checks=[button.hidden,banner.classList.contains('connecting'),el('networkTitle').textContent]
       const deadline=reconnectAt
       network('internet');checks.push(button.hidden,deadline===reconnectAt,el('networkTitle').textContent)
       network('panel');checks.push(el('networkTitle').textContent)
       reconnectAt=performance.now()-1;network('bot');checks.push(!button.hidden)
       network('');checks.push(button.hidden,banner.hidden,reconnectAt===0)
       const oldLive=live,pair=document.querySelector('.pairScreen')
       live=false;pair.showModal();pair.dispatchEvent(new Event('cancel',{cancelable:true}))
       checks.push(!pair.open,banner.classList.contains('reading'),!el('returnToPairing').hidden)
       el('hideNetwork').click()
       checks.push(pair.open,pair.querySelector('h1').textContent,banner.hidden)
       pair.querySelector('.pairLink:nth-child(3)').click()
       el('returnToPairing').click()
       checks.push(pair.open,!banner.classList.contains('reading'))
       pair.close();live=oldLive;network('')
       return checks
     })()");
     File.WriteAllText(Path.Combine(store,"network-smoke.log"),networkUi);
     var cleanupUi=await core.ExecuteScriptAsync(@"(()=>{
       const parent=toolDialog('Storage')
       cleanupPanel(parent)
       const panel=document.querySelector('dialog.cleanupPanel')
       const [mode,scope,days]=panel.querySelectorAll('select')
       const checks=[mode.value,scope.value,days.value,panel.querySelectorAll('input:checked').length]
       mode.value='clear';mode.onchange();checks.push(days.parentElement.hidden)
       mode.value='compact';mode.onchange();checks.push(scope.parentElement.hidden)
       panel.close();parent.close();return checks
     })()");
     File.WriteAllText(Path.Combine(store,"cleanup-smoke.log"),cleanupUi);
     var expiry=await core.ExecuteScriptAsync(@"(()=>{
       try{
         const c={group:true,groupTimer:7776000,timerCheckedAt:Date.now(),ts:1,msgs:new Map([['1',{expiresAt:Date.now()+7776000000}]])}
         const body=document.createElement('div');body.append(make('div','gpText'))
         const data={members:[],timer:c.groupTimer,admin:true,desc:'',name:'Grupo'}
         let active=true
         const tagUpdate=groupEditors({c,data,body,face:document.createElement('div'),title:document.createElement('div'),valid:()=>active,duration:String})
         body.querySelector('.gpSetting').click()
         const editor=document.querySelector('dialog.toolPanel[open]:last-of-type')
         const choice=editor.querySelector('.adminSwitch button'),draft=editor.querySelector('input')
         const locked=editor.querySelector('.primaryTool').disabled
         draft.value='Teste';draft.dispatchEvent(new Event('input'))
         tagUpdate({badge:true,label:'Outro'})
         const tagChecks=[locked,choice.getAttribute('aria-pressed'),draft.value,!editor.querySelector('.primaryTool').disabled]
         editor.close()
         active=false
         const previous=current
         let warning
         try{current={...c,to:'demo-expiry'};expiryWarning(current,Date.now()+3600000);warning=el('expiryNotice').textContent}
         finally{current=previous;expiryWarning(null,Infinity)}
         return [tagChecks,warning,temporaryBadge(c).title,body.querySelector('.expiryCard').textContent,!!document.querySelector('#pinStrip svg')]
       }catch(e){return String(e)}
     })()");
     File.WriteAllText(Path.Combine(store,"expiry-smoke.log"),expiry);
     var stories=await core.ExecuteScriptAsync(@"(()=>{try{
       const old=storyRows,now=Date.now(),demo=Array.from({length:7},(_,i)=>({j:'status@broadcast',owner:'me',k:'demo-'+i,m:true,t:now-7000+i*1000})),six=demo.slice(0,6)
       for(const r of six)localStorage.setItem(storyKey(r),String(r.t))
       updateStories([...six,{...six[0],t:now-86400001}]);storyMenu()
       const result=[storyRows.length,resumeStory(six)===six[0],resumeStory(demo)===demo[6],storyNeighbor(demo,['me'],six[5],1)===demo[6],storyPanel.classList.contains('stDock'),storyPanel.innerText.slice(0,125)]
       const channel='123456789@newsletter'
       updateStories([...six,{j:channel,owner:channel,k:'demo-channel',name:'Bot Devs!',t:now}])
       const tab=Array.from(storyPanel.querySelectorAll('button')).find(b=>b.textContent==='Canais')
       tab.click();result.push(storyPanel.open,storyPanel.ownerOrder.join()===channel,storyPanel.textContent.includes('Bot Devs!'))
       storyPanel.close();for(const r of six)localStorage.removeItem(storyKey(r));updateStories(old);return result
     }catch(e){return String(e)}})()");
     File.WriteAllText(Path.Combine(store,"status-smoke.log"),stories);
     var captions=await core.ExecuteScriptAsync(@"(()=>{
       try{
         const results=[]
         for(const type of ['Foto','Vídeo','Documento']){
           const row={mine:true,id:'demo-caption',ts:Date.now(),photo:{type,caption:'teste'},text:type==='Documento'?'arquivo':'teste'}
           messageMenu(new MouseEvent('contextmenu'),current,row,document.createElement('div'))
           const button=[...el('chatMenu').querySelectorAll('button')].find(x=>x.textContent==='Editar legenda')
           button.click()
           results.push([type,el('draft').open,el('draftText').value,el('draftText').maxLength,el('draftTitle').textContent])
           el('draft').close()
         }
         return results
       }catch(e){return String(e)}
     })()");
     File.WriteAllText(Path.Combine(store,"caption-smoke.log"),captions);
     var ui=await core.ExecuteScriptAsync(@"(()=>{
       try{
         const settings=toolDialog('Test');startupSwitch(settings);settings.append(disconnectButton(document.createElement('p')));const changes=showChangelog('1.2.31');const versions=changes.querySelectorAll('article').length;changes.close();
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
     await core.ExecuteScriptAsync(@"(async()=>{
       const original=window.fetch
       const canvas=document.createElement('canvas')
       const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp'))
       const info=btoa(JSON.stringify({pack:'Pacote teste',author:'Autor teste'}))
       window.fetch=(url,opts)=>url==='./play'&&JSON.parse(opts.body).id==='demo-sticker'?Promise.resolve(new Response(blob,{headers:{'X-Sticker-Info':info}})):original(url,opts)
       const bubble=make('div','bubble')
       bubble.append(make('span','quoted','Teste'))
       el('history').append(bubble)
       inlinePlayer(bubble,{id:'demo-sticker',ts:Date.now(),photo:{type:'Figurinha',sound:true}},{name:'Teste',to:'demo'})
       await bubble.querySelector('.loadFile').loadFile()
       const img=bubble.querySelector('.stickerFile')
       img.click()
       const dialog=document.querySelector('.stickerViewer')
       window.stickerTest=[dialog.innerText.includes('Pacote teste'),dialog.innerText.includes('Autor teste'),!!dialog.querySelector('.soundToggle'),getComputedStyle(bubble).backgroundColor,img.offsetWidth]
       dialog.close()
       setTimeout(()=>{window.stickerTest.push(!!bubble.querySelector('.soundToggle'));bubble.release();bubble.remove()},50)
       window.fetch=original
     })().catch(e=>window.stickerTest=e.message)");
     await System.Threading.Tasks.Task.Delay(500);
     var gallery=await core.ExecuteScriptAsync(@"(()=>{
       const full=document.createElement('canvas').toDataURL()
       const samples=[1,2,3].map(id=>({id,ts:Date.now(),photo:{type:'Foto'},text:'Teste '.repeat(120),full}))
       viewAlbum(samples,1,current||{name:'Teste'})
       const d=document.querySelector('.chatGallery')
       d.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))
       d.querySelector('.albumStage img').click()
       const result=[d.querySelector('.galleryCount').textContent,d.querySelectorAll('.galleryThumb').length,!!d.querySelector('.zoomed'),d.scrollWidth<=d.clientWidth,d.scrollHeight<=d.clientHeight]
       d.close();return result
     })()");
     File.WriteAllText(Path.Combine(store,"gallery-smoke.log"),gallery);
     var channels=await core.ExecuteScriptAsync(@"(()=>{
       const d=document.querySelector('.chPage'),feed=d.querySelector('.chFeed')
       d.querySelector('.chTop [title=Pesquisar]').click()
       const q=d.querySelector('.chQuery'),count=feed.querySelectorAll('.chPost').length
       q.value='Teste 17';q.dispatchEvent(new Event('input'))
       return [window.stickerTest,window.cancelledTest,count,feed.querySelectorAll('.chPost').length,feed.querySelector('.chReact')?.textContent,!q.hidden,!!document.querySelector('#archiveRail svg'),feed.clientHeight,d.querySelector('.chIdentity')?.textContent]
     })()");
     File.WriteAllText(Path.Combine(store,"ui-smoke.log"),ui+" "+state+" "+channels);
     Show();
     if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
     var initial=WindowState;
     trayMenu.Items[0].PerformClick();
     bool hidden=!Visible&&tray.Visible;
     trayMenu.Items[0].PerformClick();
     File.WriteAllText(Path.Combine(store,"tray-smoke.log"),hidden+" "+Visible+" "+(initial==WindowState)+" "+trayMenu.Items[1].Text);
     trayMenu.Items[1].PerformClick();
    };
   }
   var opts=new ProcessStartInfo(Path.Combine(root,"node.exe"),"index.js --desktop"+(demo?" --demo":"")){
    WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true
   };
   service=new Process{StartInfo=opts,EnableRaisingEvents=true};
   service.OutputDataReceived+=(s,e)=>{
     if(e.Data==null||!e.Data.StartsWith("ZAPO_READY ")||closing)return;
     int port;if(!int.TryParse(e.Data.Substring(11),out port))return;
     BeginInvoke((Action)(()=>{origin="http://127.0.0.1:"+port;core.Navigate(origin+(demo && Array.IndexOf(Environment.GetCommandLineArgs(),"--test-second")>=0?"/?session=segundo":"/"));}));
   };
   service.Exited+=(s,e)=>{if(!closing)BeginInvoke((Action)(()=>{if(!closing){MessageBox.Show("O serviço local encerrou. Confira se a porta já está em uso.","ZapoClient");Close();}}));};
   service.Start();service.BeginOutputReadLine();service.BeginErrorReadLine();
  }catch(Exception ex){MessageBox.Show(ex.Message,"ZapoClient");Close();}
 }
}
