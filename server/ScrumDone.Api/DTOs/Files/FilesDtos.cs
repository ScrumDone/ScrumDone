using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json.Serialization;
using System.Threading.Tasks;

namespace ScrumDone.Api.DTOs.Files
{
    public class FilesQueryDto
    {
        public IEnumerable<Guid>? ProjectIds { get; set; }
        public IEnumerable<Guid>? AssignmentIds { get; set; }
        public IEnumerable<Guid>? MessageIds { get; set; }
        public IEnumerable<Guid>? LabelIds { get; set; }
        public bool? Standalone { get; set; } = false;
        public bool? Unassigned { get; set; }
        
        public int Page { get; set; } = 1;
        public int Limit { get; set; } = 50;
    }

    public class FileUploadDto
    {
        public required IFormFile File { get; set; }
        public string? Description { get; set; }
        public bool? IsPublic { get; set; }
        public Guid? ProjectId { get; set; }
        public Guid? AssignmentId { get; set; }
        public Guid? MessageId { get; set; }
        public List<Guid> LabelIds { get; set; } = [];
    }

    public class FileLabelsUpdateDto
    {
        public List<Guid> LabelIds { get; set; } = [];
    }

    public class FileAccessUpdateDto
    {
        public List<Guid> Add { get; set; } = [];
        public List<Guid> Remove { get; set; } = [];
    }

    public class FileUpdateDto
    {
        private readonly HashSet<string> _setProperties = new();
        [JsonIgnore]
        public IReadOnlySet<string> SetProperties => _setProperties;

        public string? Description
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(Description)); }
        }
        public bool? IsPublic
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(IsPublic)); }
        }
    }

    public record FileDto(
        Guid Id, 
        string Name, 
        long SizeBytes, 
        DateTimeOffset CreatedAt, 
        Guid AuthorId,
        bool IsPublic, 
        string? Description, 
        Guid? ProjectId, 
        Guid? AssignmentId, 
        Guid? MessageId,
        IEnumerable<FileLabelDto> Labels
    );
}