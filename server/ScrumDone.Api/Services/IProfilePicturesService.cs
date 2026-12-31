using ScrumDone.Api.DTOs.Users;

namespace ScrumDone.Api.Services
{
    public interface IProfilePicturesService
    {
        Task<UserSummaryDto> UploadAsync(Guid userId, ProfilePictureUploadDto dto, CancellationToken ct);
        Task<(Stream Content, string ContentType)> DownloadAsync(Guid userId, CancellationToken ct);
        Task RemoveAsync(Guid userId, CancellationToken ct);
    }
}
