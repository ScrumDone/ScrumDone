using System.Text.Json.Serialization;
using ScrumDone.Api.Data.Common;

namespace ScrumDone.Api.Data
{
    public class Notification : IHasCreatedAt, IHasUpdatedAt, IHasSoftDelete
    {
        public Guid Id { get; set; }
        public bool IsRead { get; set; }

        // Unread notifications of the same type and resource are grouped into one, null = never grouped
        public Guid? ResourceId { get; set; }
        // Everything the notification mentions, stored as json
        public List<NotificationItem> Items { get; set; } = new();

        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
        public bool IsDeleted { get; set; }
        public DateTimeOffset? DeletedAt { get; set; }

        public Guid? AuthorId { get; set; }
        public Guid NotifiedId { get; set; }
        public Guid NotificationTypeId { get; set; }
        public NotificationType NotificationType { get; set; }
        public User Author { get; set; }
        public User Notified { get; set; }
    }

    public class NotificationItem
    {
        public NotificationResourceType ResourceType { get; set; }
        // null = cannot be opened anymore
        public Guid? ResourceId { get; set; }
        // kept here, because the resource may be deleted later. Messages have the name of their assignment.
        public string Name { get; set; }
        // where a message or file is, or the project of a deleted assignment
        public Guid? AssignmentId { get; set; }
        public Guid? ProjectId { get; set; }
    }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum NotificationResourceType
    {
        Assignment,
        Project,
        Message,
        File
    }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum ReportType
    {
        Workload,
        Sprints,
        SprintsVelocity,
        Completed,
        SprintBurnup,
        ProjectsAtRisk
    }
}
