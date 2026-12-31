using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Data;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Mappers
{
    public static class UserMapper
    {
        public static UserSummaryDto ToSummaryDto(this User user) =>
            new(user.Id, user.Name, ProfilePictureUrls.ToPublicUrl(user));
    }
}
