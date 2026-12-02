using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using DynamicIsland.Models;
using DynamicIsland.Services;
using DynamicIsland.UI;
using WinForms = System.Windows.Forms;
using Drawing = System.Drawing;
using Color = System.Windows.Media.Color;
using ColorConverter = System.Windows.Media.ColorConverter;
using Brushes = System.Windows.Media.Brushes;

namespace DynamicIsland;

public partial class MainWindow : Window
{
    private enum IslandMode { Hidden, Compact, Approval, Expanded }

    private const int GWL_EXSTYLE = -20;
    private const int WS_EX_TOOLWINDOW = 0x00000080;
    private static readonly IntPtr HWND_TOPMOST = new(-1);
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;
    private const uint SWP_SHOWWINDOW = 0x0040;

    [DllImport("user32.dll")]
    private static extern int GetWindowLong(IntPtr hwnd, int index);

    [DllImport("user32.dll")]
    private static extern int SetWindowLong(IntPtr hwnd, int index, int newStyle);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetWindowPos(
        IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

    private readonly DispatcherTimer _topmostTimer = new();

    private readonly BridgeServer _bridge = new(47891);
    private readonly Dictionary<AgentId, AgentStatusInfo> _agents = new();
    private readonly List<ApprovalRequest> _pendingApprovals = new();
    private readonly DispatcherTimer _idleTimer = new();
    private readonly DispatcherTimer _processTimer = new();

    private (AgentId Left, AgentId Right) _pinned = (AgentId.Claude, AgentId.Agy);
    private IslandMode _currentMode = IslandMode.Compact;
    private bool _isHovered;
    private bool _isExpanded;
    private WinForms.NotifyIcon? _trayIcon;
    private int _selectedScreenIndex = -1;
    private readonly string? _captureOutDir;
    private bool _pointerDown;
    private bool _isDragging;
    private System.Drawing.Point _dragStartCursor;
    private double _dragStartLeft;

    public MainWindow(string? captureOutDir = null)
    {
        _captureOutDir = captureOutDir;
        InitializeComponent();

        foreach (AgentId id in new[] { AgentId.Claude, AgentId.Agy, AgentId.Codex, AgentId.Grok, AgentId.Gemini, AgentId.Custom })
        {
            _agents[id] = new AgentStatusInfo
            {
                Id = id,
                Active = id == AgentId.Claude || id == AgentId.Agy,
                Status = (id == AgentId.Claude || id == AgentId.Agy) ? "working" : "idle",
                Task = "Pronto"
            };
        }

        _idleTimer.Interval = TimeSpan.FromMilliseconds(850);
        _idleTimer.Tick += (_, _) =>
        {
            _idleTimer.Stop();
            if (!_isHovered && !_isExpanded && !_isDragging && _pendingApprovals.Count == 0)
            {
                SetMode(IslandMode.Hidden);
            }
        };

        _topmostTimer.Interval = TimeSpan.FromSeconds(1.5);
        _topmostTimer.Tick += (_, _) => EnforceTopmost();

        _processTimer.Interval = TimeSpan.FromSeconds(25);
        _processTimer.Tick += (_, _) => ScanProcesses();

        Loaded += MainWindow_Loaded;
        Closing += MainWindow_Closing;
        PreviewKeyDown += MainWindow_PreviewKeyDown;
    }

    private void MainWindow_Loaded(object sender, RoutedEventArgs e)
    {
        // Hide from Alt+Tab
        var hwnd = new WindowInteropHelper(this).Handle;
        int exStyle = GetWindowLong(hwnd, GWL_EXSTYLE);
        SetWindowLong(hwnd, GWL_EXSTYLE, exStyle | WS_EX_TOOLWINDOW);

        // Start on the monitor where the cursor currently is
        var cursor = WinForms.Cursor.Position;
        var screens = WinForms.Screen.AllScreens;
        _selectedScreenIndex = Array.FindIndex(screens, s => s.Bounds.Contains(cursor));
        if (_selectedScreenIndex < 0) _selectedScreenIndex = 0;

        PositionOnSelectedScreen();
        RefreshLogos();
        RebuildAgentsList();

        if (!string.IsNullOrWhiteSpace(_captureOutDir))
        {
            Dispatcher.BeginInvoke(DispatcherPriority.ApplicationIdle, new Action(() =>
            {
                CaptureDocsScreenshots(_captureOutDir);
                System.Windows.Application.Current.Shutdown();
            }));
            return;
        }

        SetupBridge();
        SetupTray();
        ScanProcesses();

        if (Resources["WaveStoryboard"] is Storyboard sb) sb.Begin(this);

        // Peek briefly on startup, then auto-hide cleanly
        SetMode(IslandMode.Compact, force: true);
        EnforceTopmost();
        _idleTimer.Start();
        _topmostTimer.Start();
        _processTimer.Start();
    }

    private void EnforceTopmost()
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd != IntPtr.Zero)
        {
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    }

    private void MoveToCursorMonitorAndReveal()
    {
        var cursor = WinForms.Cursor.Position;
        var screens = WinForms.Screen.AllScreens;
        int idx = Array.FindIndex(screens, s => s.Bounds.Contains(cursor));
        if (idx >= 0) _selectedScreenIndex = idx;
        PositionOnSelectedScreen();
        _isExpanded = true;
        SetMode(IslandMode.Expanded, force: true);
        EnforceTopmost();
        RebuildTrayMenu();
    }

    private void SetupBridge()
    {
        _bridge.AgentStatusReceived += payload =>
        {
            Dispatcher.Invoke(() =>
            {
                var id = AgentCatalog.Parse(payload.Agent);
                if (_agents.TryGetValue(id, out var info))
                {
                    info.Status = payload.Status ?? "working";
                    info.Task = payload.Task ?? info.Task;
                    info.Project = payload.Project ?? info.Project;
                    info.Active = payload.Active ?? true;
                    info.UpdatedAt = DateTime.Now;
                }
                RefreshLogos();
                RebuildAgentsList();
                WakeBriefly();
            });
        };

        _bridge.ApprovalRequested += req =>
        {
            Dispatcher.Invoke(() =>
            {
                _pendingApprovals.RemoveAll(a => a.Id == req.Id);
                _pendingApprovals.Insert(0, req);
                _isExpanded = false;
                UpdateApprovalUI();
                SetMode(IslandMode.Approval, force: true);
                Topmost = true;
            });
        };

        _bridge.ApprovalResolvedExternally += (id, _) =>
        {
            Dispatcher.Invoke(() =>
            {
                _pendingApprovals.RemoveAll(a => a.Id == id);
                AdvanceAfterApproval();
            });
        };

        _bridge.ShowRequested += () =>
        {
            Dispatcher.Invoke(MoveToCursorMonitorAndReveal);
        };

        _bridge.Start();
        BridgeUrlText.Text = _bridge.BaseUrl;
        FooterStatusText.Text = $"127.0.0.1:{_bridge.Port} • .NET 8";
    }

    private void SetupTray()
    {
        Drawing.Icon? icon = null;
        var iconPath = System.IO.Path.Combine(AppContext.BaseDirectory, "icon.ico");
        if (File.Exists(iconPath))
        {
            try { icon = new Drawing.Icon(iconPath); } catch { }
        }
        icon ??= Drawing.SystemIcons.Application;

        _trayIcon = new WinForms.NotifyIcon
        {
            Icon = icon,
            Text = "Dynamic Island — AI Agents Hub",
            Visible = true
        };

        RebuildTrayMenu();
        _trayIcon.Click += (_, ev) =>
        {
            if (ev is WinForms.MouseEventArgs mea && mea.Button == WinForms.MouseButtons.Left)
            {
                Dispatcher.Invoke(() =>
                {
                    _isExpanded = !_isExpanded;
                    SetMode(_isExpanded ? IslandMode.Expanded : IslandMode.Compact);
                });
            }
        };
    }

    private void RebuildTrayMenu()
    {
        if (_trayIcon == null) return;
        var menu = new WinForms.ContextMenuStrip();

        var monitorMenu = new WinForms.ToolStripMenuItem("Escolher Monitor");
        var screens = WinForms.Screen.AllScreens;
        for (int i = 0; i < screens.Length; i++)
        {
            int idx = i;
            var sc = screens[i];
            var item = new WinForms.ToolStripMenuItem(
                $"Monitor {i + 1} ({sc.Bounds.Width}x{sc.Bounds.Height}){(i == _selectedScreenIndex ? " ✓" : "")}");
            item.Click += (_, _) => Dispatcher.Invoke(() =>
            {
                _selectedScreenIndex = idx;
                PositionOnSelectedScreen();
                WakeBriefly();
                RebuildTrayMenu();
            });
            monitorMenu.DropDownItems.Add(item);
        }
        menu.Items.Add(monitorMenu);
        menu.Items.Add(new WinForms.ToolStripSeparator());

        var testClaude = new WinForms.ToolStripMenuItem("Testar Aprovação (Claude)");
        testClaude.Click += (_, _) => Dispatcher.Invoke(() => SimulateApproval(AgentId.Claude));
        menu.Items.Add(testClaude);

        var testAgy = new WinForms.ToolStripMenuItem("Testar Aprovação (AGY)");
        testAgy.Click += (_, _) => Dispatcher.Invoke(() => SimulateApproval(AgentId.Agy));
        menu.Items.Add(testAgy);

        var testCodex = new WinForms.ToolStripMenuItem("Testar Aprovação (Codex)");
        testCodex.Click += (_, _) => Dispatcher.Invoke(() => SimulateApproval(AgentId.Codex));
        menu.Items.Add(testCodex);

        menu.Items.Add(new WinForms.ToolStripSeparator());

        var installHook = new WinForms.ToolStripMenuItem("Instalar Hook Claude (sem auto-approve)");
        installHook.Click += (_, _) => Dispatcher.Invoke(() =>
        {
            var (_, msg) = ClaudeHookInstaller.Install(_bridge.Port);
            _trayIcon.ShowBalloonTip(2500, "Dynamic Island", msg, WinForms.ToolTipIcon.Info);
        });
        menu.Items.Add(installHook);

        menu.Items.Add(new WinForms.ToolStripSeparator());

        var quit = new WinForms.ToolStripMenuItem("Sair");
        quit.Click += (_, _) => Dispatcher.Invoke(() => System.Windows.Application.Current.Shutdown());
        menu.Items.Add(quit);

        _trayIcon.ContextMenuStrip = menu;
    }

    private void PositionOnSelectedScreen()
    {
        var screens = WinForms.Screen.AllScreens;
        if (screens.Length == 0) return;
        if (_selectedScreenIndex < 0 || _selectedScreenIndex >= screens.Length) _selectedScreenIndex = 0;

        var screen = screens[_selectedScreenIndex];
        var source = PresentationSource.FromVisual(this);
        double dpiX = source?.CompositionTarget?.TransformToDevice.M11 ?? 1.0;
        double dpiY = source?.CompositionTarget?.TransformToDevice.M22 ?? 1.0;

        double leftDip = screen.Bounds.Left / dpiX;
        double topDip = screen.Bounds.Top / dpiY;
        double widthDip = screen.Bounds.Width / dpiX;

        Left = leftDip + (widthDip - Width) / 2.0;
        Top = topDip;
    }

    private void SetMode(IslandMode mode, bool force = false)
    {
        if (_currentMode == mode && !force) return;
        _currentMode = mode;

        IdleView.Visibility = mode == IslandMode.Hidden ? Visibility.Visible : Visibility.Collapsed;
        CompactView.Visibility = mode == IslandMode.Compact ? Visibility.Visible : Visibility.Collapsed;
        ApprovalView.Visibility = mode == IslandMode.Approval ? Visibility.Visible : Visibility.Collapsed;
        ExpandedView.Visibility = mode == IslandMode.Expanded ? Visibility.Visible : Visibility.Collapsed;

        if (Resources["WaveStoryboard"] is Storyboard sb)
        {
            if (mode == IslandMode.Compact) sb.Begin(this, true);
            else sb.Stop(this);
        }

        double targetWidth = mode switch
        {
            IslandMode.Hidden => 46,
            IslandMode.Compact => 122,
            IslandMode.Approval => 308,
            IslandMode.Expanded => 304,
            _ => 122
        };

        double targetY = mode == IslandMode.Hidden ? -1 : 3;
        double targetOpacity = mode == IslandMode.Hidden ? 0.30 : 1.0;
        IslandShell.CornerRadius = mode is IslandMode.Hidden or IslandMode.Compact
            ? new CornerRadius(14)
            : new CornerRadius(20);

        var dur = TimeSpan.FromMilliseconds(mode == IslandMode.Hidden ? 160 : 280);
        IEasingFunction ease = mode == IslandMode.Hidden
            ? new CubicEase { EasingMode = EasingMode.EaseOut }
            : new BackEase { EasingMode = EasingMode.EaseOut, Amplitude = 0.22 };

        IslandShell.BeginAnimation(WidthProperty, new DoubleAnimation(targetWidth, dur) { EasingFunction = ease });
        IslandSlide.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(targetY, dur) { EasingFunction = ease });
        IslandShell.BeginAnimation(OpacityProperty, new DoubleAnimation(targetOpacity, TimeSpan.FromMilliseconds(150)));
        EnforceTopmost();
    }

    private void WakeBriefly()
    {
        if (_pendingApprovals.Count > 0 || _isExpanded) return;
        SetMode(IslandMode.Compact);
        _idleTimer.Stop();
        _idleTimer.Start();
    }

    private void RefreshLogos()
    {
        LeftLogoHost.Content = AgentLogos.Create(_pinned.Left, 14);
        RightLogoHost.Content = AgentLogos.Create(_pinned.Right, 14);
        HeaderLogo1.Content = AgentLogos.Create(_pinned.Left, 13);
        HeaderLogo2.Content = AgentLogos.Create(_pinned.Right, 13);

        LeftDot.Fill = new SolidColorBrush((Color)ColorConverter.ConvertFromString(
            _agents[_pinned.Left].Status == "idle" ? "#64748B" : "#4ADE80"));
        RightDot.Fill = new SolidColorBrush((Color)ColorConverter.ConvertFromString(
            _agents[_pinned.Right].Status == "idle" ? "#64748B" : "#38BDF8"));
    }

    private void RebuildAgentsList()
    {
        AgentsTabPanel.Children.Clear();
        foreach (var id in new[] { AgentId.Claude, AgentId.Agy, AgentId.Codex, AgentId.Grok, AgentId.Gemini })
        {
            var meta = AgentCatalog.Meta[id];
            var info = _agents[id];
            bool isPinned = _pinned.Left == id || _pinned.Right == id;

            var row = new Border
            {
                Background = new SolidColorBrush(isPinned ? Color.FromArgb(26, 255, 255, 255) : Color.FromArgb(12, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(isPinned ? Color.FromArgb(62, 255, 255, 255) : Color.FromArgb(22, 255, 255, 255)),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(9),
                Padding = new Thickness(8, 5, 6, 5),
                Margin = new Thickness(0, 0, 0, 4),
                Cursor = System.Windows.Input.Cursors.Hand
            };

            var grid = new Grid();
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            var logo = AgentLogos.Create(id, 13);
            Grid.SetColumn(logo, 0);
            grid.Children.Add(logo);

            var labelPanel = new StackPanel
            {
                Orientation = System.Windows.Controls.Orientation.Horizontal,
                VerticalAlignment = VerticalAlignment.Center,
                Margin = new Thickness(7, 0, 0, 0)
            };
            labelPanel.Children.Add(new TextBlock
            {
                Text = meta.ShortName,
                Foreground = Brushes.White,
                FontSize = 10.5,
                FontWeight = FontWeights.Medium
            });
            if (isPinned)
            {
                labelPanel.Children.Add(new TextBlock
                {
                    Text = " • na ilha",
                    Foreground = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#7DD3FC")),
                    FontSize = 9.5,
                    VerticalAlignment = VerticalAlignment.Center
                });
            }
            if (info.DetectedByProcess)
            {
                labelPanel.Children.Add(new Ellipse
                {
                    Width = 5,
                    Height = 5,
                    Fill = new SolidColorBrush((Color)ColorConverter.ConvertFromString("#4ADE80")),
                    Margin = new Thickness(5, 0, 0, 0)
                });
            }
            Grid.SetColumn(labelPanel, 1);
            grid.Children.Add(labelPanel);

            var testBtn = new System.Windows.Controls.Button
            {
                Content = "Testar",
                Height = 20,
                Padding = new Thickness(7, 0, 7, 0),
                FontSize = 9.5,
                Style = (Style)Resources["GlassButton"]
            };
            testBtn.Click += (_, ev) =>
            {
                ev.Handled = true;
                _isExpanded = false;
                SimulateApproval(id);
            };
            Grid.SetColumn(testBtn, 2);
            grid.Children.Add(testBtn);

            row.Child = grid;
            row.MouseLeftButtonUp += (_, _) =>
            {
                if (!isPinned)
                {
                    _pinned = (id, _pinned.Left);
                    RefreshLogos();
                    RebuildAgentsList();
                }
            };

            AgentsTabPanel.Children.Add(row);
        }
    }

    private void UpdateApprovalUI()
    {
        var req = _pendingApprovals.FirstOrDefault();
        if (req == null) return;

        var meta = AgentCatalog.Meta[req.Agent];
        ApprovalLogoHost.Content = AgentLogos.Create(req.Agent, 14);
        ApprovalAgentText.Text = meta.ShortName;
        ApprovalTitleText.Text = req.Title;
        ApprovalCommandText.Text = string.IsNullOrWhiteSpace(req.Command) ? req.Tool : req.Command;

        if (_pendingApprovals.Count > 1)
        {
            ApprovalQueueBadge.Visibility = Visibility.Visible;
            ApprovalQueueText.Text = $"1/{_pendingApprovals.Count}";
        }
        else
        {
            ApprovalQueueBadge.Visibility = Visibility.Collapsed;
        }
    }

    private void ResolveTopApproval(string decision)
    {
        var req = _pendingApprovals.FirstOrDefault();
        if (req == null) return;

        _pendingApprovals.RemoveAt(0);
        _bridge.ResolveWaiter(req.Id, decision);
        AdvanceAfterApproval();
    }

    private void AdvanceAfterApproval()
    {
        if (_pendingApprovals.Count > 0)
        {
            UpdateApprovalUI();
            SetMode(IslandMode.Approval, force: true);
        }
        else
        {
            SetMode(_isHovered ? IslandMode.Compact : IslandMode.Hidden);
            if (_isHovered)
            {
                _idleTimer.Stop();
            }
            else
            {
                _idleTimer.Stop();
                _idleTimer.Start();
            }
        }
    }

    private void SimulateApproval(AgentId agent)
    {
        var (tool, title, cmd) = agent switch
        {
            AgentId.Claude => ("Bash", "Permitir comando no terminal?", "git push origin main"),
            AgentId.Agy => ("EditFile", "Aplicar alterações?", "DynamicIsland/MainWindow.xaml"),
            AgentId.Codex => ("Shell", "Executar build?", "dotnet publish -c Release"),
            AgentId.Grok => ("Deploy", "Confirmar deploy em produção?", "vercel deploy --prod"),
            _ => ("Tool", "Confirmar ação?", "run-agent-task")
        };

        _pendingApprovals.Insert(0, new ApprovalRequest
        {
            Agent = agent,
            Tool = tool,
            Title = title,
            Command = cmd
        });
        _isExpanded = false;
        UpdateApprovalUI();
        SetMode(IslandMode.Approval, force: true);
    }

    private void ScanProcesses()
    {
        var running = ProcessWatcher.ScanRunningAgents();
        bool changed = false;
        foreach (var kv in _agents)
        {
            bool isUp = running.Contains(kv.Key);
            if (kv.Value.DetectedByProcess != isUp)
            {
                kv.Value.DetectedByProcess = isUp;
                if (isUp) kv.Value.Status = "working";
                changed = true;
            }
        }
        if (changed)
        {
            RefreshLogos();
            RebuildAgentsList();
        }
    }

    private void Hotzone_MouseEnter(object sender, System.Windows.Input.MouseEventArgs e)
    {
        _isHovered = true;
        _idleTimer.Stop();
        if (_pendingApprovals.Count == 0 && !_isExpanded)
        {
            SetMode(IslandMode.Compact);
        }
    }

    private void Hotzone_MouseLeave(object sender, System.Windows.Input.MouseEventArgs e)
    {
        _isHovered = false;
        if (_pendingApprovals.Count == 0 && !_isExpanded)
        {
            _idleTimer.Stop();
            _idleTimer.Start();
        }
    }

    private void DragHandle_MouseDown(object sender, MouseButtonEventArgs e)
    {
        if (e.OriginalSource is DependencyObject dep && FindParentButton(dep) != null)
            return;

        _pointerDown = true;
        _isDragging = false;
        _dragStartCursor = WinForms.Cursor.Position;
        _dragStartLeft = Left;
        (sender as UIElement)?.CaptureMouse();
    }

    private void DragHandle_MouseMove(object sender, System.Windows.Input.MouseEventArgs e)
    {
        if (!_pointerDown || e.LeftButton != MouseButtonState.Pressed) return;

        var cur = WinForms.Cursor.Position;
        double dxPx = cur.X - _dragStartCursor.X;
        if (!_isDragging && Math.Abs(dxPx) >= 4)
        {
            _isDragging = true;
        }

        if (_isDragging)
        {
            var source = PresentationSource.FromVisual(this);
            double dpiX = source?.CompositionTarget?.TransformToDevice.M11 ?? 1.0;
            double dpiY = source?.CompositionTarget?.TransformToDevice.M22 ?? 1.0;
            Left = _dragStartLeft + (dxPx / dpiX);

            // Snap top edge to whichever monitor the cursor is currently on
            var screens = WinForms.Screen.AllScreens;
            int idx = Array.FindIndex(screens, s => s.Bounds.Contains(cur));
            if (idx >= 0)
            {
                _selectedScreenIndex = idx;
                Top = screens[idx].Bounds.Top / dpiY;
            }
        }
    }

    private void DragHandle_MouseUp(object sender, MouseButtonEventArgs e)
    {
        _pointerDown = false;
        _isDragging = false;
        (sender as UIElement)?.ReleaseMouseCapture();
    }

    private void CompactView_MouseUp(object sender, MouseButtonEventArgs e)
    {
        bool wasDragging = _isDragging;
        _pointerDown = false;
        _isDragging = false;
        (sender as UIElement)?.ReleaseMouseCapture();

        if (!wasDragging)
        {
            _isExpanded = true;
            _idleTimer.Stop();
            SetMode(IslandMode.Expanded);
        }
    }

    private static System.Windows.Controls.Button? FindParentButton(DependencyObject child)
    {
        DependencyObject? current = child;
        while (current != null)
        {
            if (current is System.Windows.Controls.Button btn) return btn;
            current = VisualTreeHelper.GetParent(current);
        }
        return null;
    }

    private void CloseExpanded_Click(object sender, RoutedEventArgs e)
    {
        _isExpanded = false;
        SetMode(_isHovered ? IslandMode.Compact : IslandMode.Hidden);
        _idleTimer.Start();
    }

    private void ApproveButton_Click(object sender, RoutedEventArgs e) => ResolveTopApproval("allow");
    private void DenyButton_Click(object sender, RoutedEventArgs e) => ResolveTopApproval("deny");
    private void TestApproval_Click(object sender, RoutedEventArgs e) => SimulateApproval(_pinned.Left);

    private void TabAgents_Click(object sender, RoutedEventArgs e)
    {
        AgentsTabPanel.Visibility = Visibility.Visible;
        LinkTabPanel.Visibility = Visibility.Collapsed;
        TabAgentsBtn.Background = new SolidColorBrush(Color.FromArgb(30, 255, 255, 255));
        TabLinkBtn.Background = Brushes.Transparent;
    }

    private void TabLink_Click(object sender, RoutedEventArgs e)
    {
        AgentsTabPanel.Visibility = Visibility.Collapsed;
        LinkTabPanel.Visibility = Visibility.Visible;
        TabLinkBtn.Background = new SolidColorBrush(Color.FromArgb(30, 255, 255, 255));
        TabAgentsBtn.Background = Brushes.Transparent;
    }

    private void InstallClaudeHook_Click(object sender, RoutedEventArgs e)
    {
        var (_, msg) = ClaudeHookInstaller.Install(_bridge.Port);
        HookFeedbackText.Text = msg;
        HookFeedbackText.Visibility = Visibility.Visible;
    }

    private void CopyBridge_Click(object sender, RoutedEventArgs e)
    {
        System.Windows.Clipboard.SetText(_bridge.BaseUrl);
        CopyBridgeBtn.Content = "Copiado";
        var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1.5) };
        t.Tick += (_, _) => { CopyBridgeBtn.Content = "Copiar"; t.Stop(); };
        t.Start();
    }

    private void Quit_Click(object sender, RoutedEventArgs e) => System.Windows.Application.Current.Shutdown();

    private void MainWindow_PreviewKeyDown(object sender, System.Windows.Input.KeyEventArgs e)
    {
        if (_pendingApprovals.Count > 0)
        {
            if (e.Key == Key.Enter) ResolveTopApproval("allow");
            else if (e.Key == Key.Escape) ResolveTopApproval("deny");
        }
        else if (_isExpanded && e.Key == Key.Escape)
        {
            _isExpanded = false;
            SetMode(IslandMode.Compact);
        }
    }

    private void CaptureDocsScreenshots(string outDir)
    {
        Directory.CreateDirectory(outDir);

        void RenderShot(string fileName, int canvasW, int canvasH)
        {
            IslandShell.BeginAnimation(WidthProperty, null);
            IslandShell.BeginAnimation(OpacityProperty, null);
            IslandSlide.BeginAnimation(TranslateTransform.YProperty, null);
            IslandShell.Opacity = 1;
            IslandSlide.Y = 0;

            UpdateLayout();

            // Render actual WPF IslandShell over a clean macOS-style dark gradient backdrop
            var dv = new DrawingVisual();
            using (var dc = dv.RenderOpen())
            {
                var bg = new LinearGradientBrush(
                    (Color)ColorConverter.ConvertFromString("#0B1020"),
                    (Color)ColorConverter.ConvertFromString("#151C32"),
                    new System.Windows.Point(0, 0),
                    new System.Windows.Point(1, 1));
                dc.DrawRectangle(bg, null, new Rect(0, 0, canvasW, canvasH));

                var glow1 = new RadialGradientBrush(
                    Color.FromArgb(70, 56, 189, 248),
                    Color.FromArgb(0, 56, 189, 248));
                dc.DrawEllipse(glow1, null, new System.Windows.Point(canvasW * 0.25, canvasH * 0.2), 180, 110);

                var glow2 = new RadialGradientBrush(
                    Color.FromArgb(65, 224, 123, 84),
                    Color.FromArgb(0, 224, 123, 84));
                dc.DrawEllipse(glow2, null, new System.Windows.Point(canvasW * 0.78, canvasH * 0.25), 180, 110);

                var vb = new VisualBrush(IslandShell) { Stretch = Stretch.None };
                double w = IslandShell.ActualWidth;
                double h = IslandShell.ActualHeight;
                dc.DrawRectangle(vb, null, new Rect((canvasW - w) / 2.0, 18, w, h));
            }

            const double scale = 2.0;
            var rtb = new RenderTargetBitmap(
                (int)(canvasW * scale),
                (int)(canvasH * scale),
                96 * scale,
                96 * scale,
                PixelFormats.Pbgra32);
            rtb.Render(dv);

            var enc = new PngBitmapEncoder();
            enc.Frames.Add(BitmapFrame.Create(rtb));
            using var fs = File.Create(System.IO.Path.Combine(outDir, fileName));
            enc.Save(fs);
        }

        // 1. Compact slim dual-agent pill
        _pendingApprovals.Clear();
        _isExpanded = false;
        IdleView.Visibility = Visibility.Collapsed;
        CompactView.Visibility = Visibility.Visible;
        ApprovalView.Visibility = Visibility.Collapsed;
        ExpandedView.Visibility = Visibility.Collapsed;
        IslandShell.Width = 122;
        IslandShell.CornerRadius = new CornerRadius(14);
        RenderShot("compact-pill.png", 360, 74);

        // 2. Real Approval Notification (Claude Code)
        _pendingApprovals.Clear();
        _pendingApprovals.Add(new ApprovalRequest
        {
            Agent = AgentId.Claude,
            Tool = "Bash",
            Title = "Permitir comando no terminal?",
            Command = "git push origin main"
        });
        UpdateApprovalUI();
        CompactView.Visibility = Visibility.Collapsed;
        ApprovalView.Visibility = Visibility.Visible;
        ExpandedView.Visibility = Visibility.Collapsed;
        IslandShell.Width = 308;
        IslandShell.CornerRadius = new CornerRadius(20);
        RenderShot("approval-notification.png", 420, 156);

        // 3. Slim Expanded Panel
        _pendingApprovals.Clear();
        _agents[AgentId.Claude].DetectedByProcess = true;
        _agents[AgentId.Agy].DetectedByProcess = true;
        RebuildAgentsList();
        ApprovalView.Visibility = Visibility.Collapsed;
        ExpandedView.Visibility = Visibility.Visible;
        IslandShell.Width = 304;
        IslandShell.CornerRadius = new CornerRadius(20);
        RenderShot("expanded-panel.png", 420, 290);
    }

    private void MainWindow_Closing(object? sender, System.ComponentModel.CancelEventArgs e)
    {
        _idleTimer.Stop();
        _topmostTimer.Stop();
        _processTimer.Stop();
        _bridge.Dispose();
        if (_trayIcon != null)
        {
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
        }
    }
}
