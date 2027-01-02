using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Data;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Mappers
{
    public static class UserMapper
    {
        public static UserSummaryDto ToSummaryDto(this User user) =>
            new(user.Id, user.Name, ProfilePictureUrls.ToPublicUrl(user));

        public static UserListItemDto ToListItemDto(this User user, bool includeBlocked) =>
            new(user.Id, user.Name, ProfilePictureUrls.ToPublicUrl(user),
                includeBlocked ? user.LockoutEnabled && user.LockoutEnd > DateTimeOffset.UtcNow : null);
    }
}
