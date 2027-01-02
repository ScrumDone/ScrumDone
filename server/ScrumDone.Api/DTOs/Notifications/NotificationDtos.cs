using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.DTOs.Notifications
{
    public record NotificationDto(
        Guid Id,
        bool IsRead,
        DateTimeOffset CreatedAt,
        // one of NotificationTypeNames, the client writes the text
        string Type,
        string HexColor,
        // everything mentioned, newest last. Never empty.
        IEnumerable<NotificationItemDto> Items,
        UserSummaryDto? AuthorProfile
    );

    // What to open:
    //   Assignment - the assignment; when deleted (no ResourceId) its project
    //   Message    - the message in the assignment AssignmentId
    //   Project    - the project; nothing when the user was removed from it (no ResourceId)
    //   File       - the assignment AssignmentId, else files of the project ProjectId, else the file library
    public record NotificationItemDto(
        NotificationResourceType ResourceType,
        Guid? ResourceId,
        string Name,
        Guid? AssignmentId,
        Guid? ProjectId
    );

    public class NotificationQueryDto
    {
        // the unread count is TotalCount of isRead=false
        public bool? IsRead { get; set; }
        public int Page { get; set; } = 1;
        public int Limit { get; set; } = 20;
    }
}
