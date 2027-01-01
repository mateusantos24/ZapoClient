using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;
using System.Drawing;
using System.Threading.Tasks;
class Launcher {
 [STAThread] static void Main(string[] args){
  Application.EnableVisualStyles();
  string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ZapoClient");
  string dest=Path.Combine(root,"app-"+Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N"));
  bool demo=Array.IndexOf(args,"--demo")>=0;
  bool test=demo&&Array.IndexOf(args,"--smoke")>=0;
  var splash=new Form{Text="ZapoClient",Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),ClientSize=new Size(340,176),FormBorderStyle=FormBorderStyle.None,StartPosition=FormStartPosition.CenterScreen,BackColor=Color.FromArgb(16,26,32),ForeColor=Color.White};
  var image=new PictureBox{Image=splash.Icon.ToBitmap(),SizeMode=PictureBoxSizeMode.Zoom,Left=138,Top=24,Width=64,Height=64};
  splash.Controls.Add(image);
  splash.Controls.Add(new Label{Text="Preparando o ZapoClient…",TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Segoe UI",11),Top=94,Width=340,Height=40});
  splash.Controls.Add(new ProgressBar{Style=ProgressBarStyle.Marquee,Left=60,Top=144,Width=220,Height=4});
  splash.Shown+=async (s,e)=>{
   try{
    if(!Directory.Exists(dest))await Task.Run(()=>{
     Directory.CreateDirectory(root);
     string tmp=dest+"-"+Guid.NewGuid().ToString("N");
     using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip"))
     using(var zip=new ZipArchive(stream,ZipArchiveMode.Read))zip.ExtractToDirectory(tmp);
     try{Directory.Move(tmp,dest);}catch(IOException){if(!Directory.Exists(dest))throw;}
    });
    string app=Path.Combine(dest,"ZapoClient");
    var opts=new ProcessStartInfo(Path.Combine(app,"ZapoClient.exe"),test?"--demo --smoke":demo?"--demo":""){WorkingDirectory=app,UseShellExecute=false};
    opts.EnvironmentVariables["ZAPO_DESKTOP_STORE"]=Path.Combine(root,test?"test-store":"store");
    Process.Start(opts);
   }catch(Exception err){MessageBox.Show(err.Message,"ZapoClient");}
   splash.Close();
  };
  Application.Run(splash);
 }
}
