using System.Diagnostics;
using NetClient.Shared.Models;

namespace NetClient.Shared.Services;

/// <summary>
/// Lightweight process handle abstraction for safe disposal and deterministic unit testing.
/// </summary>
public interface IProcessHandle : IDisposable
{
    int Id { get; }
    int SessionId { get; }
    bool HasExited { get; }
    int ExitCode { get; }
    string? MainModuleFileName { get; }
}

internal sealed class SystemProcessHandle : IProcessHandle
{
    private readonly Process _process;

    public SystemProcessHandle(Process process)
    {
        _process = process;
    }

    public int Id => _process.Id;
    public int SessionId => _process.SessionId;
    public bool HasExited => _process.HasExited;
    public int ExitCode => _process.ExitCode;
    public string? MainModuleFileName => _process.MainModule?.FileName;

    public void Dispose() => _process.Dispose();
}

/// <summary>
/// Shared helper for validating, detecting, and launching game executables in an interactive Windows user session.
/// </summary>
public class GameProcessLauncher
{
    private readonly Func<string, bool> _fileExists;
    private readonly Func<string, IProcessHandle[]> _getProcessesByName;
    private readonly Func<ProcessStartInfo, IProcessHandle?> _startProcess;
    private readonly Func<int> _getCurrentSessionId;

    public GameProcessLauncher(
        Func<string, bool>? fileExists = null,
        Func<string, IProcessHandle[]>? getProcessesByName = null,
        Func<ProcessStartInfo, IProcessHandle?>? startProcess = null,
        Func<int>? getCurrentSessionId = null)
    {
        _fileExists = fileExists ?? File.Exists;
        _getProcessesByName = getProcessesByName ?? DefaultGetProcessesByName;
        _startProcess = startProcess ?? DefaultStartProcess;
        _getCurrentSessionId = getCurrentSessionId ?? DefaultGetCurrentSessionId;
    }

    private static IProcessHandle[] DefaultGetProcessesByName(string processName)
    {
        var procs = Process.GetProcessesByName(processName);
        var handles = new IProcessHandle[procs.Length];
        for (int i = 0; i < procs.Length; i++)
        {
            handles[i] = new SystemProcessHandle(procs[i]);
        }
        return handles;
    }

    private static IProcessHandle? DefaultStartProcess(ProcessStartInfo psi)
    {
        var proc = Process.Start(psi);
        return proc != null ? new SystemProcessHandle(proc) : null;
    }

    private static int DefaultGetCurrentSessionId()
    {
        using var current = Process.GetCurrentProcess();
        return current.SessionId;
    }

    /// <summary>
    /// Checks whether a game process matching the exact executable path and target Windows Session ID is currently running.
    /// Ensures every enumerated process handle is disposed properly and handles MainModule access exceptions safely.
    /// </summary>
    public bool IsGameAlreadyRunning(string executablePath, int? targetSessionId = null)
    {
        if (string.IsNullOrWhiteSpace(executablePath))
            return false;

        string fullTargetPath;
        try
        {
            fullTargetPath = Path.GetFullPath(executablePath.Trim());
        }
        catch
        {
            return false;
        }

        var processName = Path.GetFileNameWithoutExtension(fullTargetPath);
        if (string.IsNullOrWhiteSpace(processName))
            return false;

        var sessionIdToMatch = targetSessionId ?? _getCurrentSessionId();
        var processes = _getProcessesByName(processName);
        bool foundMatch = false;

        foreach (var proc in processes)
        {
            try
            {
                if (foundMatch) continue;

                if (proc.HasExited) continue;

                if (proc.SessionId != sessionIdToMatch) continue;

                string? modulePath = null;
                try
                {
                    modulePath = proc.MainModuleFileName;
                }
                catch
                {
                    // Cannot inspect MainModule.FileName (e.g. privilege/32-64 bit mismatch):
                    // Do NOT assume the game is running solely by process name.
                    continue;
                }

                if (string.IsNullOrWhiteSpace(modulePath)) continue;

                string fullModulePath;
                try
                {
                    fullModulePath = Path.GetFullPath(modulePath);
                }
                catch
                {
                    continue;
                }

                if (string.Equals(fullModulePath, fullTargetPath, StringComparison.OrdinalIgnoreCase))
                {
                    foundMatch = true;
                }
            }
            catch
            {
                // Process may have exited between enumeration and property access.
            }
            finally
            {
                proc.Dispose();
            }
        }

        return foundMatch;
    }

    /// <summary>
    /// Validates executable existence, checks if already running in the current session, starts the process,
    /// and verifies process startup without blocking on launcher exit.
    /// </summary>
    public GameLaunchAck Launch(GameLaunchPayload payload, string machineId)
    {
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

        var execPath = payload.ExecutablePath.Trim();
        if (!_fileExists(execPath))
        {
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = "Game chưa được cài đặt hoặc không tìm thấy file thực thi trên máy trạm."
            };
        }

        var currentSessionId = _getCurrentSessionId();
        if (IsGameAlreadyRunning(execPath, currentSessionId))
        {
            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = true,
                Message = $"Trò chơi {payload.GameName ?? Path.GetFileNameWithoutExtension(execPath)} đang chạy trên máy trạm."
            };
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = execPath,
                WorkingDirectory = Path.GetDirectoryName(execPath) ?? string.Empty,
                UseShellExecute = true
            };

            using var started = _startProcess(psi);
            if (started == null)
            {
                return new GameLaunchAck
                {
                    RequestId = requestId,
                    MachineId = machineId,
                    GameId = gameId,
                    Success = false,
                    Error = "Không thể khởi tạo tiến trình game (Process.Start trả về null)."
                };
            }

            if (!started.HasExited)
            {
                return new GameLaunchAck
                {
                    RequestId = requestId,
                    MachineId = machineId,
                    GameId = gameId,
                    Success = true,
                    Message = $"Đã khởi chạy {payload.GameName ?? "game"} trên máy trạm."
                };
            }

            // Launcher exited immediately after spawning: verify whether game process is running or exited cleanly
            if (IsGameAlreadyRunning(execPath, currentSessionId) || started.ExitCode == 0)
            {
                return new GameLaunchAck
                {
                    RequestId = requestId,
                    MachineId = machineId,
                    GameId = gameId,
                    Success = true,
                    Message = $"Đã khởi chạy {payload.GameName ?? "game"} trên máy trạm."
                };
            }

            return new GameLaunchAck
            {
                RequestId = requestId,
                MachineId = machineId,
                GameId = gameId,
                Success = false,
                Error = $"Tiến trình game thoát ngay với mã lỗi ({started.ExitCode})."
            };
        }
        catch (Exception ex)
        {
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
