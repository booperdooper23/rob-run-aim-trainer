// ROB RUN Aim Trainer launcher: serves ./www on 127.0.0.1 and opens it as a fullscreen Edge/Chrome app window.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

static class Program {
  static string Mime(string p) => Path.GetExtension(p).ToLowerInvariant() switch {
    ".html" => "text/html; charset=utf-8", ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8",
    ".json" => "application/json", ".png" => "image/png", ".jpg" => "image/jpeg", ".woff2" => "font/woff2", _ => "application/octet-stream" };
  static string www;

  static async Task Handle(TcpClient c) {
    using (c) {
      try {
        c.NoDelay = true; var ns = c.GetStream();
        var buf = new byte[8192]; int n = 0, r;
        while (n < buf.Length && (r = await ns.ReadAsync(buf, n, buf.Length - n)) > 0) { n += r; if (Encoding.ASCII.GetString(buf, 0, n).Contains("\r\n\r\n")) break; }
        var req = Encoding.ASCII.GetString(buf, 0, n); var line = req.Split("\r\n")[0].Split(' ');
        string path = line.Length > 1 ? line[1] : "/"; int q = path.IndexOf('?'); if (q >= 0) path = path[..q];
        string rel = Uri.UnescapeDataString(path.TrimStart('/')); if (rel == "") rel = "index.html";
        if (rel == "__quit") { // close the trainer's browser window(s)
          var ok = Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); await ns.WriteAsync(ok);
          foreach (var bn in new[]{"msedge","chrome"}) foreach (var p in Process.GetProcessesByName(bn)) { try { if (p.MainWindowTitle.Contains("Aim Trainer")) p.CloseMainWindow(); } catch { } }
          return; }
        string full = Path.GetFullPath(Path.Combine(www, rel));
        if (!full.StartsWith(Path.GetFullPath(www)) || !File.Exists(full)) {
          var nf = Encoding.ASCII.GetBytes("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); await ns.WriteAsync(nf); return; }
        using var fs = File.OpenRead(full);
        var head = Encoding.ASCII.GetBytes($"HTTP/1.1 200 OK\r\nContent-Type: {Mime(full)}\r\nContent-Length: {fs.Length}\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n");
        await ns.WriteAsync(head); await fs.CopyToAsync(ns);
      } catch { }
    }
  }

  static bool ProfileLocked(string profile) {
    string lf = Path.Combine(profile, "lockfile"); if (!File.Exists(lf)) return false;
    try { using var f = File.Open(lf, FileMode.Open, FileAccess.ReadWrite, FileShare.None); return false; } catch { return true; }
  }

  [STAThread]
  static void Main() {
    www = Path.Combine(AppContext.BaseDirectory, "www");
    TcpListener listener; try { listener = new TcpListener(IPAddress.Loopback, 47615); listener.Start(); } catch { listener = new TcpListener(IPAddress.Loopback, 0); listener.Start(); }
    int port = ((IPEndPoint)listener.LocalEndpoint).Port;
    var cts = new CancellationTokenSource();
    Task.Run(async () => { while (!cts.IsCancellationRequested) { try { var c = await listener.AcceptTcpClientAsync(); _ = Task.Run(() => Handle(c)); } catch { if (cts.IsCancellationRequested) break; } } });

    string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RobRunAimTrainer", "browser");
    Directory.CreateDirectory(profile);
    string[] browsers = {
      Environment.ExpandEnvironmentVariables(@"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
      Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
      Environment.ExpandEnvironmentVariables(@"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
      Environment.ExpandEnvironmentVariables(@"%LocalAppData%\Google\Chrome\Application\chrome.exe") };
    string exe = Array.Find(browsers, File.Exists) ?? "msedge.exe";
    Process.Start(new ProcessStartInfo(exe,
      $"--app=http://127.0.0.1:{port}/index.html --user-data-dir=\"{profile}\" --start-fullscreen --no-first-run --no-default-browser-check " +
      "--disable-features=Translate --ignore-gpu-blocklist --enable-gpu-rasterization --disable-gpu-vsync --disable-frame-rate-limit --autoplay-policy=no-user-gesture-required")
      { UseShellExecute = false });

    // keep serving while the trainer's browser profile is open
    var start = DateTime.Now; bool seen = false;
    while (true) {
      Thread.Sleep(1500);
      bool locked = ProfileLocked(profile);
      if (locked) seen = true;
      if (seen && !locked) break;
      if (!seen && (DateTime.Now - start).TotalSeconds > 90) break;
    }
    cts.Cancel(); listener.Stop();
  }
}
