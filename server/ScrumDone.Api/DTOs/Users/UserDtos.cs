using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Http;

namespace ScrumDone.Api.DTOs.Users
{
    public record UserSummaryDto(
        Guid Id,
        string Name,
        string? ProfilePictureUrl = null
    );

    /// <summary>User on the GET /api/users list. IsBlocked is filled in only for an admin, null for everyone else.</summary>
    public record UserListItemDto(
        Guid Id,
        string Name,
        string? ProfilePictureUrl,
        bool? IsBlocked
    );

    public class ProfilePictureUploadDto
    {
        public required IFormFile File { get; set; }
    }

    public class UserCreateDto
    {
        public required string Name { get; set; }
        public required Guid RoleId { get; set; }
        public string? ProfilePictureUrl { get; set; }
    }

    public class UserUpdateDto
    {
        private readonly HashSet<string> _setProperties = new();
        [JsonIgnore]
        public IReadOnlySet<string> SetProperties => _setProperties;

        // adds property when declared in body
        // helps support the PATCH partial update logic
        //    - omission in body -> no update, don't add to set properties
        //    - null -> set to empty, add to set properties
        //    - value -> set to value, add to set properties

        public string? Name
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(Name)); }
        }
    }

    public class UserUpdateAsAdminDto
    {
        private readonly HashSet<string> _setProperties = new();
        [JsonIgnore]
        public IReadOnlySet<string> SetProperties => _setProperties;

        // adds property when declared in body
        // helps support the PATCH partial update logic
        //    - omission in body -> no update, don't add to set properties
        //    - null -> set to empty, add to set properties
        //    - value -> set to value, add to set properties

        public string? Name
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(Name)); }
        }

        public string? UserName
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(UserName)); }
        }

        public string? Email
        {
            get => field;
            set { field = value; _setProperties.Add(nameof(Email)); }
        }
    }

    public class UserQueryDto
    {
        public int Page { get; set; } = 1;
        public int Limit { get; set; } = 10;
    }

    public class UserPermissionDto
    {
        public required string PermissionName { get; set; }
        public required Guid Id { get; set; }
    }
}
