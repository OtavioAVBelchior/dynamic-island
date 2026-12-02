using System;
using System.IO;
using System.Threading;
using System.Windows;

namespace DynamicIsland;

public partial class App : System.Windows.Application
{
    private Mutex? _singleInstanceMutex;
    private MainWindow? _mainWindow;

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        DispatcherUnhandledException += (_, ex) =>
        {
            LogError("DispatcherUnhandledException", ex.Exception);
            ex.Handled = true;
        };
        AppDomain.CurrentDomain.UnhandledException += (_, ex) =>
        {
            LogError("UnhandledException", ex.ExceptionObject as Exception);
        };

        if (e.Args.Length >= 2 && e.Args[0] == "--capture-docs")
        {
            var win = new MainWindow(captureOutDir: e.Args[1]);
            win.Show();
            return;
        }

        _singleInstanceMutex = new Mutex(true, "DynamicIslandWindows11_SingleInstance_v2", out bool createdNew);
        if (!createdNew)
        {
            // Bring existing instance to the current cursor monitor and reveal it!
            try
            {
                using var client = new System.Net.Http.HttpClient { Timeout = TimeSpan.FromMilliseconds(800) };
                client.PostAsync("http://127.0.0.1:47891/api/show", null).GetAwaiter().GetResult();
            }
            catch { }
            Shutdown();
            return;
        }

        try
        {
            _mainWindow = new MainWindow();
            _mainWindow.Show();
        }
        catch (Exception ex)
        {
            LogError("OnStartup", ex);
            Shutdown();
        }
    }

    private static void LogError(string where, Exception? ex)
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "error.log");
            File.AppendAllText(path, $"[{DateTime.Now:HH:mm:ss}] {where}: {ex}\n\n");
        }
        catch { }
    }

    protected override void OnExit(ExitEventArgs e)
    {
        try { _singleInstanceMutex?.ReleaseMutex(); } catch { }
        _singleInstanceMutex?.Dispose();
        base.OnExit(e);
    }
}
