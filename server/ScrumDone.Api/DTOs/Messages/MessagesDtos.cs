using Microsoft.AspNetCore.Http;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Users;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ScrumDone.Api.DTOs.Messages
{
    public class MessageDto
    {
        public Guid Id { get; set; }
        public Guid? ParentMessageId { get; set; }
        public bool IsEdited { get; set; }
        public bool IsDeleted { get; set; }
        public string Text { get; set; }
        public ReactionsDto Reactions { get; set; }
        public UserSummaryDto AuthorProfile { get; set; }
        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
    }

    public class MessageCreateDto
    {
        public Guid? ParentMessageId { get; set; }
        public required string Text { get; set; }
    }

    public class MessageCreateFormDto
    {
        public Guid? ParentMessageId { get; set; }
        public string Text { get; set; } = "";
        public List<IFormFile> Files { get; set; } = [];
    }

    public class MessageUpdateDto
    {
        public required string Text { get; set; }
    }

    public class MessagesQueryDto
    {
        public int Page { get; set; } = 1;
        public int Limit { get; set; } = 50;
    };

    public class ReactionCreateDto
    {
        public required string Emoji { get; set; }
    }

    public class ReactionRemoveDto
    {
        public required string Emoji { get; set; }
    }

    // sent to clients that have the assignment open, see LiveEvents
    public record MessageEditedDto(Guid Id, string Text, DateTimeOffset UpdatedAt);
    public record ReactionEventDto(Guid MessageId, string Emoji, Guid UserId);

    public class ReactionsDto
    {
        public required List<ReactionCount> reactionCounts { get; set; } 
    }

    public class ReactionCount
    {
        public required string Emoji { get; set; }
        public required int Count { get; set; }
        public bool ReactedByMe { get; set; }
    }
}