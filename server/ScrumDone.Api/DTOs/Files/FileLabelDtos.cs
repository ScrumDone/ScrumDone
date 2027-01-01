using System.Text.Json.Serialization;

namespace ScrumDone.Api.DTOs.Files
{
    public record FileLabelDto(
        Guid Id,
        string Name,
        string HexColor
    );

    public class FileLabelCreateDto
    {
        public string Name { get; set; }
        public string? HexColor { get; set; }
    }

    public class FileLabelUpdateDto
    {
        private readonly HashSet<string> _setProperties = new();
        [JsonIgnore]
        public IReadOnlySet<string> SetProperties => _setProperties;

        // omission in body -> no update
        // null -> set to empty
        // value -> set to value
        public string? Name
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(Name)); }
        }
        public string? HexColor
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(HexColor)); }
        }
    }
}
