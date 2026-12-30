using System;
using System.Collections.Generic;
using System.Text;
using System.Text.Json.Serialization;

namespace NetClient.Shared.Models
{
    public class NotificationItem
    {
        [JsonPropertyName("id")]
        public Guid Id { get; set; } = Guid.NewGuid();

        [JsonPropertyName("groupType")]
        public string GroupType { get; set; } = string.Empty;

        [JsonPropertyName("groupTitle")]
        public string GroupTitle { get; set; } = string.Empty;

        [JsonPropertyName("type")]
        public string Type { get; set; } = string.Empty;

        [JsonPropertyName("title")]
        public string Title { get; set; } = string.Empty;

        [JsonPropertyName("message")]
        public string Message { get; set; } = string.Empty;

        [JsonPropertyName("createdAt")]
        public DateTime CreatedAt { get; set; } = DateTime.Now;

        [JsonPropertyName("isRead")]
        public bool IsRead { get; set; }

        [JsonPropertyName("isGrouped")]
        public bool IsGrouped { get; set; } = true;
    }
}