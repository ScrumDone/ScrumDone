using System.Diagnostics.Eventing.Reader;
using ScrumDone.Api.Data.Common;

namespace ScrumDone.Api.Data
{
    public class Report : IHasCreatedAt, IHasSoftDelete
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public ReportType Type { get; set; }

        public bool IsSaved { get; set; } = false;
        public DateTimeOffset? SavedAt { get; set; }

        public string DataJson { get; set; }
        public string? ParametersJson { get; set; }

        public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
        public bool IsDeleted { get; set; }
        public DateTimeOffset? DeletedAt { get; set; }
        public DateTimeOffset? ExpiresAt { get; set; } 

        public Guid? ProjectId { get; set; }
        public Project? Project { get; set; }

        public Guid AuthorId { get; set; }
        public User Author { get; set; }
    }
}
