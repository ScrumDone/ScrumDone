using ScrumDone.Api.Data.Common;

namespace ScrumDone.Api.Data
{
    public class NotificationType : IHasCreatedAt, IHasUpdatedAt, IHasSoftDelete
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public string HexColor { get; set; }

        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
        public bool IsDeleted { get; set; }
        public DateTimeOffset? DeletedAt { get; set; }

        public List<Notification> Notifications { get; set; } = new();
    }

    // NotificationType.Name values, seeded in SeederProdDb
    public static class NotificationTypeNames
    {
        public const string AssignmentAssigned = "AssignmentAssigned";
        public const string AssignmentUnassigned = "AssignmentUnassigned";
        public const string AssignmentDeleted = "AssignmentDeleted";
        public const string AssignmentDueDateChanged = "AssignmentDueDateChanged";
        public const string AssignmentBlocked = "AssignmentBlocked";
        public const string AssignmentsDueTomorrow = "AssignmentsDueTomorrow";
        public const string MessageCreated = "MessageCreated";
        public const string MessageReply = "MessageReply";
        public const string MessageReaction = "MessageReaction";
        public const string ProjectMemberAdded = "ProjectMemberAdded";
        public const string ProjectMemberRemoved = "ProjectMemberRemoved";
        public const string FileShared = "FileShared";
    }
}
