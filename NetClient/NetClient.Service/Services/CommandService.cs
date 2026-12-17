using Microsoft.Extensions.Logging;
using NetClient.Shared.Models;
using NetClient.Shared.Services;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Security.Principal;
using System.Text.Json;
using NetClient.Service;
namespace NetClient.Service.Services;

public class CommandService
{
    private readonly ILogger<CommandService> _logger;
    private readonly SessionService _sessionService;
    private readonly IpcServerService _ipcServerService;
    private readonly SunshineService _sunshineService;
    private readonly GameProcessLauncher _gameLauncher;
    private readonly Func<bool> _isSessionZeroOrSystem;
    private readonly Func<string, bool> _fileExists;
    private readonly TimeSpan _requestCacheTtl;
    private readonly Func<DateTimeOffset> _utcNow;
    private readonly ConcurrentDictionary<string, LaunchRequestEntry> _launchRequests = new(StringComparer.Ordinal);

    private sealed class LaunchRequestEntry
    {
        public Task<GameLaunchAck> InFlightTask { get; }
        public GameLaunchAck? CompletedAck { get; set; }
        public DateTimeOffset ExpiresAt { get; set; }
        public bool IsCompleted { get; set; }

        public LaunchRequestEntry(Task<GameLaunchAck> inFlightTask)
        {
            InFlightTask = inFlightTask;
        }
    }

    // Strict whitelist of supported commands
    private static readonly HashSet<string> Whitelist = new(StringComparer.OrdinalIgnoreCase)
    {
        "SHUTDOWN",
        "RESTART",
        "SHOW_NOTIFICATION",
        "GET_STATUS",
        "LOGIN",
        "LOGOUT",
        "REMOTE_PAIR",
    };
    public void RestartMachine()
{
    var psi = new ProcessStartInfo
    {
        FileName = "shutdown.exe",
        Arguments = "/r /t 0 /f",
        CreateNoWindow = true,
        UseShellExecute = false
    };

    Process.Start(psi);
}

    public CommandService(
        ILogger<CommandService> logger,
        SessionService sessionService,
        IpcServerService ipcServerService,
        SunshineService sunshineService,
        GameProcessLauncher? gameLauncher = null,
        Func<bool>? isSessionZeroOrSystem = null,
        Func<string, bool>? fileExists = null,
        TimeSpan? requestCacheTtl = null,
        Func<DateTimeOffset>? utcNow = null)
    {
        _logger = logger;
        _sessionService = sessionService;
        _ipcServerService = ipcServerService;
        _sunshineService = sunshineService;
        _gameLauncher = gameLauncher ?? new GameProcessLauncher();
        _isSessionZeroOrSystem = isSessionZeroOrSystem ?? DefaultIsSessionZeroOrSystem;
        _fileExists = fileExists ?? File.Exists;
        _requestCacheTtl = requestCacheTtl ?? TimeSpan.FromMinutes(5);
        _utcNow = utcNow ?? (() => DateTimeOffset.UtcNow);
    }

    private static bool DefaultIsSessionZeroOrSystem()
    {
        try
        {
            using var current = Process.GetCurrentProcess();
            if (current.SessionId == 0) return true;
        }
        catch { }

        if (!Environment.UserInteractive) return true;

        try
        {
            using var identity = WindowsIdentity.GetCurrent();
            if (identity.IsSystem) return true;
        }
        catch { }

        return false;
    }

    public async Task<CommandAck> ExecuteCommandAsync(CommandPayload payload)
    {
        var cmd = payload.Command?.Trim() ?? string.Empty;
        var machineId = _sessionService.MachineId;

        _logger.LogInformation("Received command: {Command}", cmd);

        if (string.IsNullOrWhiteSpace(cmd) || !Whitelist.Contains(cmd))
        {
            _logger.LogWarning("Command rejected: '{Command}' is not in the whitelist", cmd);
            return new CommandAck
            {
                Command = cmd,
                Success = false,
                MachineId = machineId,
                Error = $"Command '{cmd}' is not recognized or not allowed."
            };
        }

        try
        {
            switch (cmd.ToUpperInvariant())
            {
                case "SHUTDOWN":
                    return HandleShutdown(machineId);

                case "RESTART":
                    return HandleRestart(machineId);

                case "SHOW_NOTIFICATION":
                    await HandleShowNotification(payload.Message);
                    return new CommandAck { Command = cmd, Success = true, MachineId = machineId };

                case "GET_STATUS":
                    return new CommandAck
                    {
                        Command = cmd,
                        Success = true,
                        MachineId = machineId,
                        Error = $"Status: {_sessionService.CurrentStatus}, User: {_sessionService.CurrentUser ?? "None"}"
                    };

                case "LOGIN":
                    if (!string.IsNullOrWhiteSpace(payload.Username))
                    {
                        _sessionService.Login(payload.Username);
                        await _ipcServerService.SetUsernameAsync(payload.Username);
                        await _ipcServerService.HideOverlayAsync();
                        return new CommandAck { Command = cmd, Success = true, MachineId = machineId };
                    }
                    return new CommandAck { Command = cmd, Success = false, MachineId = machineId, Error = "Username is required for LOGIN" };

                case "LOGOUT":
                    _sessionService.Logout();
                    await _ipcServerService.SetUsernameAsync(string.Empty);
                    await _ipcServerService.SetStatusAsync(MachineStatus.ONLINE.ToString());
                    await _ipcServerService.ShowOverlayAsync();
                    return new CommandAck { Command = cmd, Success = true, MachineId = machineId };
                case "REMOTE_PAIR":
                    await HandleRemotePair(payload.Message);
                    return new CommandAck { Command = cmd, Success = true, MachineId = machineId };
                default:
                    return new CommandAck
                    {
                        Command = cmd,
                        Success = false,
                        MachineId = machineId,
                        Error = "Unhandled command."
                    };
            }
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error while executing command '{Command}'", cmd);
            return new CommandAck
            {
                Command = cmd,
                Success = false,
                MachineId = machineId,
                Error = ex.Message
            };
        }
    }

    private async Task HandleRemotePair(string? message)
    {
        if (string.IsNullOrWhiteSpace(message))
            throw new ArgumentException("Dữ liệu pairing không được để trống");

        string? pin = null;
        var trimmed = message.Trim();
        if (trimmed.StartsWith("{") && trimmed.EndsWith("}"))
        {
            using var document = JsonDocument.Parse(trimmed);
            if (document.RootElement.TryGetProperty("pin", out var pinElem))
            {
                pin = pinElem.GetString();
            }
        }
        else
        {
            pin = trimmed;
        }

        if (string.IsNullOrWhiteSpace(pin))
            throw new ArgumentException("Mã PIN không hợp lệ");

        // Thực hiện pairing với Sunshine
        await _sunshineService.PairAsync(pin);
    }
    
    private CommandAck HandleShutdown(string machineId)
    {
        _logger.LogWarning("Executing system SHUTDOWN...");
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "shutdown.exe",
                Arguments = "/s /t 0 /f",
                CreateNoWindow = true,
                UseShellExecute = false
            };
            Process.Start(psi);
            return new CommandAck { Command = "SHUTDOWN", Success = true, MachineId = machineId };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to invoke shutdown command");
            return new CommandAck { Command = "SHUTDOWN", Success = false, MachineId = machineId, Error = ex.Message };
        }
    }

    private CommandAck HandleRestart(string machineId)
    {
        _logger.LogWarning("Executing system RESTART...");
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = "shutdown.exe",
                Arguments = "/r /t 0 /f",
                CreateNoWindow = true,
                UseShellExecute = false
            };
            Process.Start(psi);
            return new CommandAck { Command = "RESTART", Success = true, MachineId = machineId };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to invoke restart command");
            return new CommandAck { Command = "RESTART", Success = false, MachineId = machineId, Error = ex.Message };
        }
    }

    private async Task HandleShowNotification(string? message)
    {
        var msg = string.IsNullOrWhiteSpace(message) ? "Thông báo từ quản trị viên" : message;
        _logger.LogInformation("Showing notification to user: {Message}", msg);
        await _ipcServerService.ShowNotificationAsync(msg, "Thông báo phòng máy");
    }

    public GameLaunchAck LaunchGame(GameLaunchPayload? payload)
        => LaunchGameAsync(payload).GetAwaiter().GetResult();

    public async Task<GameLaunchAck> LaunchGameAsync(GameLaunchPayload? payload, CancellationToken ct = default)
    {
        var machineId = _sessionService.MachineId;
        var requestId = payload?.RequestId?.Trim() ?? string.Empty;
        var gameId = payload?.GameId ?? 0;

        if (payload == null || string.IsNullOrWhiteSpace(requestId))
        {
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = "RequestId là bắt buộc để mở game."
            };
        }

        PruneExpiredLaunchRequests();

        while (true)
        {
            if (_launchRequests.TryGetValue(requestId, out var existing))
            {
                if (existing.IsCompleted && existing.CompletedAck != null)
                {
                    if (existing.ExpiresAt > _utcNow())
                    {
                        _logger.LogInformation("Returning cached GameLaunchAck for duplicate RequestId {RequestId}", requestId);
                        return existing.CompletedAck;
                    }
                    _launchRequests.TryRemove(new KeyValuePair<string, LaunchRequestEntry>(requestId, existing));
                    continue;
                }

                _logger.LogInformation("Awaiting in-flight game launch for concurrent RequestId {RequestId}", requestId);
                return await existing.InFlightTask;
            }

            var tcs = new TaskCompletionSource<GameLaunchAck>(TaskCreationOptions.RunContinuationsAsynchronously);
            var entry = new LaunchRequestEntry(tcs.Task);
            if (!_launchRequests.TryAdd(requestId, entry))
            {
                continue;
            }

            try
            {
                var ack = await ExecuteLaunchCoreAsync(payload, requestId, machineId, ct);
                entry.CompletedAck = ack;
                entry.ExpiresAt = _utcNow().Add(_requestCacheTtl);
                entry.IsCompleted = true;
                tcs.TrySetResult(ack);
                return ack;
            }
            catch (Exception ex)
            {
                var errAck = new GameLaunchAck
                {
                    RequestId = requestId,
                    MachineId = machineId,
                    GameId = gameId,
                    Success = false,
                    Error = $"Lỗi khi xử lý yêu cầu mở game: {ex.Message}"
                };
                entry.CompletedAck = errAck;
                entry.ExpiresAt = _utcNow().Add(_requestCacheTtl);
                entry.IsCompleted = true;
                tcs.TrySetResult(errAck);
                return errAck;
            }
        }
    }

    private void PruneExpiredLaunchRequests()
    {
        var now = _utcNow();
        foreach (var kvp in _launchRequests)
        {
            if (kvp.Value.IsCompleted && kvp.Value.ExpiresAt <= now)
            {
                _launchRequests.TryRemove(kvp);
            }
        }
    }

    private async Task<GameLaunchAck> ExecuteLaunchCoreAsync(
        GameLaunchPayload payload,
        string requestId,
        string machineId,
        CancellationToken ct)
    {
        var gameId = payload.GameId;

        if (_sessionService.CurrentStatus != MachineStatus.IN_USE)
        {
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = "Máy trạm hiện không ở trạng thái đang sử dụng."
            };
        }

        if (string.IsNullOrWhiteSpace(payload.ExecutablePath))
        {
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = "Đường dẫn thực thi game không hợp lệ."
            };
        }

        var execPath = payload.ExecutablePath.Trim();
        if (!_fileExists(execPath))
        {
            _logger.LogWarning("Game executable not found at path: {Path}", execPath);
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = "Game chưa được cài đặt hoặc không tìm thấy file thực thi trên máy trạm."
            };
        }

        if (_isSessionZeroOrSystem())
        {
            _logger.LogInformation(
                "Service running in Session 0/LocalSystem; delegating game launch {RequestId} via IPC to interactive user session.",
                requestId);
            return await _ipcServerService.LaunchGameInUserSessionAsync(payload, ct: ct);
        }

        return _gameLauncher.Launch(payload, machineId);
    }
}
