using Microsoft.Extensions.Logging;
using NetClient.Shared.Models;
using System.Diagnostics;
using System.Text.Json;
using NetClient.Service;
namespace NetClient.Service.Services;

public class CommandService
{
    private readonly ILogger<CommandService> _logger;
    private readonly SessionService _sessionService;
    private readonly IpcServerService _ipcServerService;
    private readonly SunshineService _sunshineService;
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

    public CommandService(
        ILogger<CommandService> logger,
        SessionService sessionService,
        IpcServerService ipcServerService,
        SunshineService sunshineService)
    {
        _logger = logger;
        _sessionService = sessionService;
        _ipcServerService = ipcServerService;
        _sunshineService = sunshineService;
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

    public GameLaunchAck LaunchGame(GameLaunchPayload payload)
    {
        var machineId = _sessionService.MachineId;
        var requestId = payload?.RequestId ?? string.Empty;
        var gameId = payload?.GameId ?? 0;

        if (payload == null || string.IsNullOrWhiteSpace(payload.ExecutablePath))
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

        var execPath = payload.ExecutablePath.Trim();
        if (!File.Exists(execPath))
        {
            _logger.LogWarning("Game executable not found at path: {Path}", execPath);
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = $"Game chưa được cài đặt hoặc không tìm thấy file thực thi trên máy trạm."
            };
        }

        try
        {
            var processName = Path.GetFileNameWithoutExtension(execPath);
            if (!string.IsNullOrWhiteSpace(processName))
            {
                var running = Process.GetProcessesByName(processName);
                if (running.Length > 0)
                {
                    foreach (var p in running) p.Dispose();
                    return new GameLaunchAck
                    {
                        RequestId = requestId,
                        MachineId = machineId,
                        GameId = gameId,
                        Success = true,
                        Message = $"Trò chơi {payload.GameName ?? processName} đang chạy trên máy trạm."
                    };
                }
            }

            var psi = new ProcessStartInfo
            {
                FileName = execPath,
                WorkingDirectory = Path.GetDirectoryName(execPath) ?? string.Empty,
                UseShellExecute = true
            };
            Process.Start(psi);

            _logger.LogInformation("Launched game '{GameName}' ({Path}) for request {RequestId}", payload.GameName, execPath, requestId);
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = true,
                Message = $"Đã khởi chạy {payload.GameName ?? "game"} trên máy trạm."
            };
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to launch game '{Path}'", execPath);
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = $"Lỗi khi khởi chạy game: {ex.Message}"
            };
        }
    }
}
