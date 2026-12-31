using ScrumDone.Api.Data;

namespace ScrumDone.Api.Utilities
{
    public static class ProfilePictureUrls
    {
        public const string StoragePrefix = "avatars/";

        public static string StorageKey(Guid userId) => $"{StoragePrefix}{userId:N}";

        public static bool IsStoredAvatar(string? stored) =>
            stored != null && stored.StartsWith(StoragePrefix, StringComparison.Ordinal);

        public static string? ToPublicUrl(User user) =>
            ToPublicUrl(user.Id, user.ProfilePictureUrl, user.UpdatedAt);

        public static string? ToPublicUrl(Guid userId, string? stored, DateTimeOffset updatedAt) =>
            IsStoredAvatar(stored)
                ? $"/api/users/{userId}/profile-picture?v={updatedAt.UtcTicks}"
                : null;
    }
}
