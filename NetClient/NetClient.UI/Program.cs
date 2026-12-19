using NetClient.Shared.Models;
using NetClient.Shared.Services;
using NetClient.UI.Forms;
using NetClient.UI.Services;

namespace NetClient.UI;

internal static class Program
{
    private static Mutex? _singleInstanceMutex;

    [STAThread]
    static void Main()
    {
        const string mutexName = "Global\\NetClient_UI_SingleInstance_Mutex";
        _singleInstanceMutex = new Mutex(true, mutexName, out bool createdNew);

        if (!createdNew)
        {
            // Already running
            return;
        }

        ApplicationConfiguration.Initialize();

        var overlay = new LockOverlay();
        var notificationStore = new NotificationStore();
        var ipcClient = new IpcClientService(notificationStore);
        var notificationForm = new NotificationForm(notificationStore);
        _ = notificationForm.Handle;
        var gameLauncher = new GameProcessLauncher();

        // Show the lock screen before starting IPC so a delayed service connection
        // can never leave the desktop uncovered during startup.
        overlay.ShowOverlay();

        // Wire IPC callbacks directly to LockOverlay API
        ipcClient.OnShowOverlay += () => overlay.ShowOverlay();
        ipcClient.OnHideOverlay += () => overlay.HideOverlay();
        ipcClient.OnSetUsername += user => overlay.SetUsername(user);
        ipcClient.OnSetStatus += (status, machineId) => overlay.SetStatus(status, machineId);
        ipcClient.OnShowNotification += (msg, title) => overlay.ShowNotification(msg, title);
        ipcClient.OnLoginResult += (success, message) => overlay.ShowLoginResult(success, message);
        notificationStore.NotificationsChanged += () =>
        {
            if (overlay.IsDisposed || !overlay.IsHandleCreated) return;
            overlay.BeginInvoke(() =>
            {
                if (overlay.Visible)
                {
                    var latest = notificationStore.GetGroups()
                        .SelectMany(g => g.Items)
                        .OrderByDescending(n => n.CreatedAt)
                        .FirstOrDefault();
                    if (latest != null && !string.IsNullOrWhiteSpace(latest.Message))
                    {
                        overlay.ShowNotification(latest.Message, latest.Title);
                    }
                }
                else if (notificationStore.TotalUnread > 0)
                {
                    notificationForm.ShowNotifications();
                }
            });
        };
        ipcClient.OnLaunchGameRequested += msg =>
        {
            var payload = new GameLaunchPayload
            {
                RequestId = msg.RequestId ?? string.Empty,
                GameId = msg.GameId ?? 0,
                GameName = msg.GameName,
                ExecutablePath = msg.ExecutablePath ?? string.Empty
            };
            return Task.FromResult(gameLauncher.Launch(payload, msg.MachineId ?? string.Empty));
        };

        // Wire fake login from LockOverlay to IPC Service
        overlay.OnLoginRequested += async (username, password) =>
        {
            try
            {
                await ipcClient.SendLoginAsync(username, password);
            }
            catch (Exception ex)
            {
                overlay.ShowLoginResult(false, $"Không thể gửi yêu cầu đăng nhập: {ex.Message}");
            }
        };

        // Start background IPC client loop
        ipcClient.Start();

        Application.Run(overlay);

        ipcClient.Stop();
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
    }
}