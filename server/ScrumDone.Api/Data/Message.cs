using ScrumDone.Api.Data.Common;
using ScrumDone.Api.DTOs.Messages;

namespace ScrumDone.Api.Data
{
    public class Message : IHasCreatedAt, IHasUpdatedAt, IHasSoftDelete
    {
        public Guid Id { get; set; }
        public string Text { get; set; }
        public bool IsEdited { get; set; } = false;

        public DateTimeOffset CreatedAt { get; set; }
        public DateTimeOffset UpdatedAt { get; set; }
        public bool IsDeleted { get; set; }
        public DateTimeOffset? DeletedAt { get; set; }

        public Guid AuthorId { get; set; }
        public Guid AssignmentId { get; set; }
        public Guid? ParentMessageId { get; set; }
        public User Author { get; set; }
        public Assignment Assignment { get; set; }
        public Message? ParentMessage { get; set; }
        public List<Reaction> Reactions { get; set; } = new();
        public List<Message> Responses { get; set; } = new();
        public List<File> Attachments { get; set; } = new();

    }
}
