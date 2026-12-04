using System;
using System.Linq;
using Windows.ApplicationModel.Core;
using Windows.Gaming.Input;
using Windows.Storage;
using Windows.System;
using Windows.UI.Core;
using Windows.UI.Xaml;
using Windows.UI.Xaml.Controls;
using Microsoft.Web.WebView2.Core;

namespace SpelunkrXbox
{
    public sealed partial class MainPage : Page
    {
        private static readonly Uri TvUri = new Uri("https://spelunkr.tv/?tv");
        private readonly DispatcherTimer _gamepadTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(45) };
        private GamepadButtons _previousButtons;
        private string _lastDirection;
        private DateTimeOffset _nextRepeat;
        private DateTimeOffset _lastBackPoll;
        private DateTimeOffset _lastLastInput;
        private DateTimeOffset _toastUntil;
        private bool _leftTriggerHeld;
        private bool _rightTriggerHeld;
        private bool _initializing;

        public MainPage()
        {
            InitializeComponent();
            Loaded += MainPage_Loaded;
            Unloaded += MainPage_Unloaded;
            _gamepadTimer.Tick += GamepadTimer_Tick;
            SystemNavigationManager.GetForCurrentView().BackRequested += BackRequested;
        }

        private async void MainPage_Loaded(object sender, RoutedEventArgs e)
        {
            if (_initializing) return;
            _initializing = true;
            _gamepadTimer.Start();
            Window.Current.CoreWindow.KeyDown += CoreWindow_KeyDown;
            try
            {
                await Site.EnsureCoreWebView2Async();
                Site.CoreWebView2.NavigationStarting += NavigationStarting;
                Site.CoreWebView2.NavigationCompleted += NavigationCompleted;
                Site.CoreWebView2.ProcessFailed += ProcessFailed;

                var scriptFile = await StorageFile.GetFileFromApplicationUriAsync(
                    new Uri("ms-appx:///Assets/archive-source.js"));
                var script = await FileIO.ReadTextAsync(scriptFile);
                await Site.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(script);
                var controllerFile = await StorageFile.GetFileFromApplicationUriAsync(
                    new Uri("ms-appx:///Assets/controller.js"));
                var controllerScript = await FileIO.ReadTextAsync(controllerFile);
                await Site.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(controllerScript);
                OpenSite();
            }
            catch (Exception ex)
            {
                ShowError("Could not start the Xbox web runtime: " + ex.Message);
            }
        }

        private void MainPage_Unloaded(object sender, RoutedEventArgs e)
        {
            _gamepadTimer.Stop();
            Window.Current.CoreWindow.KeyDown -= CoreWindow_KeyDown;
            SystemNavigationManager.GetForCurrentView().BackRequested -= BackRequested;
        }

        private void CoreWindow_KeyDown(CoreWindow sender, KeyEventArgs e)
        {
            if (e.VirtualKey == VirtualKey.GamepadMenu ||
                e.VirtualKey == VirtualKey.GamepadView)
            {
                e.Handled = true;
                return;
            }
            if (e.KeyStatus.WasKeyDown) return;
            switch (e.VirtualKey)
            {
                case VirtualKey.GamepadY:
                    e.Handled = true;
                    _ = LastChannelAsync();
                    break;
            }
        }

        private void OpenSite()
        {
            if (Site.CoreWebView2 == null)
            {
                ShowError("The Xbox web runtime is unavailable.");
                return;
            }
            StatusText.Text = "Opening Spelunkr TV…";
            RetryButton.Visibility = Visibility.Collapsed;
            StatusPanel.Visibility = Visibility.Visible;
            Site.Source = TvUri;
        }

        private void NavigationStarting(CoreWebView2 sender, CoreWebView2NavigationStartingEventArgs e)
        {
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out var target) ||
                target.Scheme != Uri.UriSchemeHttps ||
                !string.Equals(target.Host, "spelunkr.tv", StringComparison.OrdinalIgnoreCase))
            {
                e.Cancel = true;
                ShowToast("External links are unavailable in this Xbox app");
                return;
            }
            StatusPanel.Visibility = Visibility.Visible;
            StatusText.Text = "Loading Spelunkr TV…";
            RetryButton.Visibility = Visibility.Collapsed;
        }

        private void NavigationCompleted(CoreWebView2 sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (e.IsSuccess)
            {
                StatusPanel.Visibility = Visibility.Collapsed;
                ShowToast("A Select  ·  B Back  ·  X Play/Pause  ·  Y Last");
            }
            else
            {
                ShowError("Spelunkr TV could not load. Check the console's connection and retry.");
            }
        }

        private void ProcessFailed(CoreWebView2 sender, CoreWebView2ProcessFailedEventArgs e)
        {
            ShowError("The TV view stopped. Press Retry to reopen it.");
        }

        private void ShowError(string message)
        {
            StatusText.Text = message;
            RetryButton.Visibility = Visibility.Visible;
            StatusPanel.Visibility = Visibility.Visible;
            RetryButton.Focus(FocusState.Programmatic);
        }

        private void ShowToast(string message)
        {
            ToastText.Text = message;
            ToastPanel.Visibility = Visibility.Visible;
            _toastUntil = DateTimeOffset.UtcNow.AddSeconds(5);
        }

        private void Retry_Click(object sender, RoutedEventArgs e) => OpenSite();

        private void BackRequested(object sender, BackRequestedEventArgs e)
        {
            e.Handled = true;
            var now = DateTimeOffset.UtcNow;
            if (now - _lastBackPoll > TimeSpan.FromMilliseconds(200))
            {
                _lastBackPoll = now;
                _ = SendKeyAsync("Escape");
            }
        }

        private void GamepadTimer_Tick(object sender, object e)
        {
            var now = DateTimeOffset.UtcNow;
            if (ToastPanel.Visibility == Visibility.Visible && now >= _toastUntil)
                ToastPanel.Visibility = Visibility.Collapsed;

            var gamepad = Gamepad.Gamepads.FirstOrDefault();
            if (gamepad == null)
            {
                _previousButtons = GamepadButtons.None;
                _lastDirection = null;
                _leftTriggerHeld = false;
                _rightTriggerHeld = false;
                return;
            }

            var reading = gamepad.GetCurrentReading();
            var buttons = reading.Buttons;
            var pressed = buttons & ~_previousButtons;
            _previousButtons = buttons;
            var rewind = TriggerPulled(reading.LeftTrigger, ref _leftTriggerHeld);
            var forward = TriggerPulled(reading.RightTrigger, ref _rightTriggerHeld);
            if (Site.CoreWebView2 == null) return;

            if (StatusPanel.Visibility == Visibility.Visible)
            {
                if ((pressed & GamepadButtons.A) != 0 && RetryButton.Visibility == Visibility.Visible)
                    OpenSite();
                return;
            }

            if ((pressed & GamepadButtons.Y) != 0) _ = LastChannelAsync();
            if ((pressed & GamepadButtons.A) != 0) _ = SelectAsync();
            if ((pressed & GamepadButtons.B) != 0)
            {
                if (now - _lastBackPoll > TimeSpan.FromMilliseconds(200))
                {
                    _lastBackPoll = now;
                    _ = SendKeyAsync("Escape");
                }
            }
            if ((pressed & GamepadButtons.X) != 0) _ = SendKeyAsync("MediaPlayPause");
            if ((pressed & GamepadButtons.LeftShoulder) != 0) _ = SendKeyAsync("ChannelDown");
            if ((pressed & GamepadButtons.RightShoulder) != 0) _ = SendKeyAsync("ChannelUp");
            if (rewind) _ = SendKeyAsync("MediaRewind");
            if (forward) _ = SendKeyAsync("MediaFastForward");

            string direction = null;
            if ((buttons & GamepadButtons.DPadUp) != 0 || reading.LeftThumbstickY > 0.65) direction = "ArrowUp";
            else if ((buttons & GamepadButtons.DPadDown) != 0 || reading.LeftThumbstickY < -0.65) direction = "ArrowDown";
            else if ((buttons & GamepadButtons.DPadLeft) != 0 || reading.LeftThumbstickX < -0.65) direction = "ArrowLeft";
            else if ((buttons & GamepadButtons.DPadRight) != 0 || reading.LeftThumbstickX > 0.65) direction = "ArrowRight";

            if (direction == null)
            {
                _lastDirection = null;
            }
            else if (direction != _lastDirection || now >= _nextRepeat)
            {
                _ = SendKeyAsync(direction);
                _nextRepeat = now.AddMilliseconds(direction == _lastDirection ? 190 : 400);
                _lastDirection = direction;
            }
        }

        private static bool TriggerPulled(double value, ref bool held)
        {
            if (value <= 0.25) held = false;
            if (value < 0.55 || held) return false;
            held = true;
            return true;
        }

        private async System.Threading.Tasks.Task LastChannelAsync()
        {
            var now = DateTimeOffset.UtcNow;
            if (now - _lastLastInput < TimeSpan.FromMilliseconds(250)) return;
            _lastLastInput = now;
            try
            {
                await Site.CoreWebView2.ExecuteScriptAsync(
                    "window.__spelunkrXboxLast&&window.__spelunkrXboxLast()");
            }
            catch (Exception)
            {
                ShowToast("Last channel could not reach the TV view");
            }
        }

        private async System.Threading.Tasks.Task SelectAsync()
        {
            try
            {
                var result = await Site.CoreWebView2.ExecuteScriptAsync(
                    "window.__spelunkrXboxSelect&&window.__spelunkrXboxSelect()");
                if (result == "\"leave\"") CoreApplication.Exit();
            }
            catch (Exception)
            {
                ShowToast("Controller input could not reach the TV view");
            }
        }

        private async System.Threading.Tasks.Task SendKeyAsync(string key)
        {
            try
            {
                var js = "window.__spelunkrXboxKey&&window.__spelunkrXboxKey('" + key + "')";
                await Site.CoreWebView2.ExecuteScriptAsync(js);
            }
            catch (Exception)
            {
                ShowToast("Controller input could not reach the TV view");
            }
        }
    }
}
