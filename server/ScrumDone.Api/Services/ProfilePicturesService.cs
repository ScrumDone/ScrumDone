using System.Net;
using Amazon.S3;
using Amazon.S3.Model;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Services
{
    public class ProfilePicturesService : IProfilePicturesService
    {
        public const long MaxFileSizeBytes = 2 * 1024 * 1024;

        private readonly AppDbContext _context;
        private readonly IAmazonS3 _s3;
        private readonly StorageOptions _options;

        public ProfilePicturesService(
            AppDbContext context,
            IAmazonS3 s3,
            IOptions<StorageOptions> options)
        {
            _context = context;
            _s3 = s3;
            _options = options.Value;
        }

        public async Task<UserSummaryDto> UploadAsync(Guid userId, ProfilePictureUploadDto dto, CancellationToken ct)
        {
            var file = dto.File;
            if (file.Length == 0)
                throw new BadRequestException("The file is empty.");
            if (file.Length > MaxFileSizeBytes)
                throw new BadRequestException($"The file exceeds {MaxFileSizeBytes / (1024 * 1024)} MB.");

            await using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer, ct);
            var bytes = buffer.ToArray();
            var contentType = DetectImageContentType(bytes);

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
                ?? throw new NotFoundException(nameof(User), userId);

            var key = ProfilePictureUrls.StorageKey(userId);
            buffer.Position = 0;

            await _s3.PutObjectAsync(new PutObjectRequest
            {
                BucketName = _options.BucketName,
                Key = key,
                InputStream = buffer,
                ContentType = contentType,
                AutoCloseStream = false
            }, ct);

            user.ProfilePictureUrl = key;
            user.UpdatedAt = DateTimeOffset.UtcNow;
            await _context.SaveChangesAsync(ct);

            return user.ToSummaryDto();
        }

        public async Task<(Stream Content, string ContentType)> DownloadAsync(Guid userId, CancellationToken ct)
        {
            var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId, ct)
                ?? throw new NotFoundException(nameof(User), userId);

            if (!ProfilePictureUrls.IsStoredAvatar(user.ProfilePictureUrl))
                throw new NotFoundException(nameof(User), userId);

            var copy = new MemoryStream();
            try
            {
                using var response = await _s3.GetObjectAsync(_options.BucketName, user.ProfilePictureUrl, ct);
                await response.ResponseStream.CopyToAsync(copy, ct);
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                throw new NotFoundException(nameof(User), userId);
            }

            var contentType = DetectImageContentType(copy.ToArray());
            copy.Position = 0;
            return (copy, contentType);
        }

        public async Task RemoveAsync(Guid userId, CancellationToken ct)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId, ct)
                ?? throw new NotFoundException(nameof(User), userId);

            var key = user.ProfilePictureUrl;
            if (!ProfilePictureUrls.IsStoredAvatar(key))
                return;

            user.ProfilePictureUrl = null;
            user.UpdatedAt = DateTimeOffset.UtcNow;
            await _context.SaveChangesAsync(ct);

            try
            {
                await _s3.DeleteObjectAsync(_options.BucketName, key, ct);
            }
            catch
            {
            }
        }

        internal static string DetectImageContentType(ReadOnlySpan<byte> bytes)
        {
            if (bytes.Length >= 8
                && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
                && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A)
                return "image/png";

            if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF)
                return "image/jpeg";

            if (bytes.Length >= 6
                && bytes[0] == (byte)'G' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F'
                && bytes[3] == (byte)'8' && (bytes[4] == (byte)'7' || bytes[4] == (byte)'9') && bytes[5] == (byte)'a')
                return "image/gif";

            if (bytes.Length >= 12
                && bytes[0] == (byte)'R' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'F'
                && bytes[8] == (byte)'W' && bytes[9] == (byte)'E' && bytes[10] == (byte)'B' && bytes[11] == (byte)'P')
                return "image/webp";

            throw new BadRequestException("The file must be a JPEG, PNG, WEBP, or GIF image.");
        }
    }
}
