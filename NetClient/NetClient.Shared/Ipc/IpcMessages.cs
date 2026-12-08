using NetClient.Shared.Models;
using System.Text.Json.Serialization;

namespace NetClient.Shared.Ipc;

public enum IpcAction
{
    ShowOverlay,
    HideOverlay,
    SetStatus,
    Notification,
    SetUsername,
    ShowNotification,
    Ping,
    Pong,
    UiReady,
    ClientLogin,
    LoginResult,
    LegacyClientLogin,
    ClientLogout,
    LaunchGame,
    LaunchGameResult
}

public class IpcMessage
{
    [JsonPropertyName("action")]
    public IpcAction Action { get; set; }

    [JsonPropertyName("username")]
    public string? Username { get; set; }

    [JsonPropertyName("password")]
    public string? Password { get; set; }

    [JsonPropertyName("notification")]
    public NotificationItem? Notification { get; set; }

    [JsonPropertyName("status")]
    public string? Status { get; set; }

    [JsonPropertyName("message")]
    public string? Message { get; set; }

    [JsonPropertyName("title")]
    public string? Title { get; set; }

    [JsonPropertyName("machineId")]
    public string? MachineId { get; set; }

    [JsonPropertyName("success")]
    public bool? Success { get; set; }

    [JsonPropertyName("requestId")]
    public string? RequestId { get; set; }

    [JsonPropertyName("gameId")]
    public int? GameId { get; set; }

    [JsonPropertyName("gameName")]
    public string? GameName { get; set; }

    [JsonPropertyName("executablePath")]
    public string? ExecutablePath { get; set; }

    [JsonPropertyName("error")]
    public string? Error { get; set; }
}

public static class IpcConstants
{
    public const string PipeName = "NetClient_Ipc_Pipe";
}
