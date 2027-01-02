using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using System.Net;
using System.Threading.Tasks;
using Amazon.S3;
using Amazon.S3.Model;
using StoredFile = ScrumDone.Api.Data.File;   // avoids a clash with System.IO.File
using Microsoft.Extensions.Options;
using ScrumDone.Api.Data;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;
using Microsoft.EntityFrameworkCore;

namespace ScrumDone.Api.Services
{
    // Storage/StorageOptions.cs
    public sealed class StorageOptions
    {
        public string ServiceUrl { get; set; } = "";
        public string Region { get; set; } = "";
        public string BucketName { get; set; } = "";
        public string AccessKey { get; set; } = "";
        public string SecretKey { get; set; } = "";
    }
    
    public class FilesService : IFilesService
    {
        public const long MaxFileSizeBytes = 25 * 1024 * 1024; // one place for all
        public const long MaxThumbnailSizeBytes = 200 * 1024;

        private readonly StorageOptions _options;
        private readonly IAmazonS3 _s3;
        private readonly AppDbContext _context;
        private readonly ILogger<FilesService> _logger;
        private readonly INotificationsService _notificationsService;

        public FilesService(
            AppDbContext context, IAmazonS3 s3, IOptions<StorageOptions> options, ILogger<FilesService> logger,
            INotificationsService notificationsService)
        {
            _notificationsService = notificationsService;
            _logger = logger;
            _options = options.Value;
            _s3 = s3;
            _context = context;
        }

        public async Task<FileDto> UploadAsync(FileUploadDto dto, Guid userId, CancellationToken ct)
        {
            var entity = CreateEntity(dto.File, userId);

            var projectId = dto.ProjectId;
            var assignmentId = dto.AssignmentId;

            if (dto.MessageId != null)
            {
                var message = await _context.Messages
                    .AsNoTracking()
                    .Where(m => m.Id == dto.MessageId)
                    .Select(m => new { m.AssignmentId, m.Assignment.ProjectId })
                    .FirstOrDefaultAsync(ct)
                    ?? throw new NotFoundException(nameof(Message), dto.MessageId.Value);

                if (dto.AssignmentId != null && dto.AssignmentId != message.AssignmentId)
                    throw new BadRequestException("The message does not belong to the given assignment.");

                if (dto.ProjectId != null && dto.ProjectId != message.ProjectId)
                    throw new BadRequestException("The message does not belong to the given project.");

                projectId = message.ProjectId;
                assignmentId = message.AssignmentId;
            }
            else if (dto.AssignmentId != null)
            {
                var assignmentProjectId = await _context.Assignments
                    .AsNoTracking()
                    .Where(a => a.Id == dto.AssignmentId)
                    .Select(a => (Guid?)a.ProjectId)
                    .FirstOrDefaultAsync(ct)
                    ?? throw new NotFoundException(nameof(Assignment), dto.AssignmentId.Value);

                if (dto.ProjectId != null && dto.ProjectId != assignmentProjectId)
                    throw new BadRequestException("The assignment does not belong to the given project.");

                projectId = assignmentProjectId;
            }
            else if (dto.ProjectId != null && !await _context.Projects.AnyAsync(p => p.Id == dto.ProjectId, ct))
            {
                throw new NotFoundException(nameof(Project), dto.ProjectId.Value);
            }

            if (projectId != null && !await _context.Projects.AnyAsync(p => p.Id == projectId && p.TeamMembers.Any(tm => tm.UserId == userId), ct))
                throw new UnauthorizedAccessException();

            var labels = await ResolveLabelsAsync(dto.LabelIds, ct);

            entity.IsPublic = dto.IsPublic ?? true;
            entity.Description = dto.Description;
            entity.ProjectId = dto.MessageId == null ? projectId : null;
            entity.AssignmentId = dto.MessageId == null ? assignmentId : null;
            entity.MessageId = dto.MessageId;
            entity.Labels = labels.Select(l => new FileFileLabelMTMRelation { FileLabelId = l.Id }).ToList();

            try
            {
                await Task.WhenAll(
                    PutObjectAsync(dto.File, entity.FilePath, ct),
                    dto.Thumbnail == null ? Task.CompletedTask : PutObjectAsync(dto.Thumbnail, ThumbnailKey(entity.Id), ct));

                _context.Files.Add(entity);
                await _context.SaveChangesAsync(ct);
            }
            catch
            {
                await DeleteObjectsAsync([entity]);   // no orphan objects
                throw;
            }

            var uploaded = ToDto(entity, labels);
            return uploaded.ProjectId == null && projectId != null
                ? uploaded with { ProjectId = projectId }
                : uploaded;
        }

        public async Task<PagedResultDto<FileDto>> ListAsync(FilesQueryDto query, Guid userId, bool isStandardUser, bool isAdmin)
        {
            var files = ApplyReadAccess(_context.Files.AsNoTracking().AsQueryable(), userId, isStandardUser, isAdmin);

            if (query.ProjectIds?.Any() == true)
            {
                var projectIds = query.ProjectIds;
                files = files.Where(f =>
                    (f.ProjectId != null && projectIds.Contains(f.ProjectId.Value))
                    || (f.AssignmentId != null && projectIds.Contains(f.Assignment!.ProjectId))
                    || (f.MessageId != null && projectIds.Contains(f.Message!.Assignment.ProjectId)));
            }
            
            if (query.AssignmentIds?.Any() == true)
                files = files.Where(f => f.AssignmentId != null && query.AssignmentIds.Contains(f.AssignmentId.Value));

            // Załączniki wiadomości są częścią konwersacji, nie repozytorium.
            // Wychodzą na liście tylko przy jawnym filtrze messageIds.
            var listingMessageAttachments = query.MessageIds?.Any() == true;
            if (listingMessageAttachments)
                files = files.Where(f => f.MessageId != null && query.MessageIds!.Contains(f.MessageId.Value));
            else
                files = files.Where(f => f.MessageId == null);

            if (query.LabelIds?.Any() == true)
            {
                var labelIds = query.LabelIds;
                files = files.Where(f => f.Labels.Any(l => labelIds.Contains(l.FileLabelId)));
            }

            if (!listingMessageAttachments)
            {
                if (query.Standalone.HasValue && query.Standalone.Value)
                    files = files.Where(f => f.ProjectId == null && f.AssignmentId == null && f.MessageId == null);

                if (query.Standalone.HasValue && !query.Standalone.Value)
                    files = files.Where(f => f.ProjectId != null || f.AssignmentId != null);

                if (query.Unassigned == true)
                    files = files.Where(f => f.AssignmentId == null);

                if (query.Unassigned == false)
                    files = files.Where(f => f.AssignmentId != null);
            }

            if (!string.IsNullOrWhiteSpace(query.Search))
            {
                var search = query.Search.Trim().ToLower();
                files = files.Where(f =>
                    f.OldFileName.ToLower().Contains(search)
                    || (f.Description != null && f.Description.ToLower().Contains(search)));
            }

            if (query.Extensions?.Any() == true)
                files = files.Where(HasExtension(query.Extensions, expected: true));

            if (query.ExcludedExtensions?.Any() == true)
                files = files.Where(HasExtension(query.ExcludedExtensions, expected: false));

            var total = await files.CountAsync();
            var items = await files
                .OrderByDescending(c => c.CreatedAt)
                .ThenBy(c => c.Id)
                .Skip((query.Page - 1) * (query.Limit))
                .Take(query.Limit)
                .Select(f => new FileDto(f.Id, f.OldFileName, f.SizeBytes, f.CreatedAt, f.AuthorId,
                        f.IsPublic, f.Description,
                        f.ProjectId
                            ?? (f.AssignmentId != null ? f.Assignment!.ProjectId : (Guid?)null)
                            ?? (f.MessageId != null ? f.Message!.Assignment.ProjectId : (Guid?)null),
                        f.AssignmentId, f.MessageId,
                        f.Labels.Select(l => new FileLabelDto(l.FileLabel.Id, l.FileLabel.Name, l.FileLabel.HexColor))))
                .ToListAsync();

            return new PagedResultDto<FileDto>(items, query.Page, query.Limit, total);
        }

        public async Task<(GetObjectResponse Object, string Name)> DownloadAsync(Guid id, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct)
        {
            var file = await LoadReadableFileAsync(id, userId, isStandardUser, isAdmin, ct);
            return (await GetObjectAsync(file, file.FilePath, ct), file.OldFileName);
        }

        public async Task<GetObjectResponse> DownloadThumbnailAsync(Guid id, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct)
        {
            var file = await LoadReadableFileAsync(id, userId, isStandardUser, isAdmin, ct);
            return await GetObjectAsync(file, ThumbnailKey(file.Id), ct);
        }

        // The message and its files are saved together: either all of it exists, or none of it.
        public async Task SaveMessageWithFilesAsync(Message message, IReadOnlyList<IFormFile> files, CancellationToken ct)
        {
            // Every file is checked before the first upload starts
            var uploads = files.Select(file => (File: file, Entity: CreateEntity(file, message.AuthorId))).ToList();

            try
            {
                await Task.WhenAll(uploads.Select(u => PutObjectAsync(u.File, u.Entity.FilePath, ct)));

                foreach (var (_, entity) in uploads)
                    entity.MessageId = message.Id;

                _context.Messages.Add(message);
                _context.Files.AddRange(uploads.Select(u => u.Entity));
                await _context.SaveChangesAsync(ct);
            }
            catch
            {
                await DeleteObjectsAsync(uploads.Select(u => u.Entity));   // no orphan objects
                throw;
            }
        }

        // Called after the database rows are gone; a storage failure only leaves an unreachable object behind.
        public async Task DeleteObjectsAsync(IEnumerable<StoredFile> files)
        {
            await Task.WhenAll(files
                .SelectMany(f => new[] { f.FilePath, ThumbnailKey(f.Id) })
                .Select(async key =>
                {
                    try { await _s3.DeleteObjectAsync(_options.BucketName, key, CancellationToken.None); }
                    catch (Exception ex) { _logger.LogWarning(ex, "Could not delete stored object {Key}", key); }
                }));
        }

        public async Task<FileDto> UpdateAsync(Guid id, FileUpdateDto dto, Guid userId, bool isAdmin)
        {
            var file = await _context.Files
                .Include(f => f.Assignment)
                .Include(f => f.Labels)
                    .ThenInclude(l => l.FileLabel)
                .FirstOrDefaultAsync(f => f.Id == id)
                ?? throw new NotFoundException(nameof(StoredFile), id);

            if (!isAdmin && file.AuthorId != userId)
                throw new UnauthorizedAccessException();

            if (dto.SetProperties.Contains(nameof(dto.Description)))
                file.Description = dto.Description;

            if (dto.SetProperties.Contains(nameof(dto.IsPublic)))
                file.IsPublic = dto.IsPublic!.Value;

            file.UpdatedAt = DateTimeOffset.UtcNow;
            await _context.SaveChangesAsync();

            var labels = file.Labels.Select(l => l.FileLabel);
            return ToDto(file, labels);
        }

        public async Task RemoveAsync(Guid id, Guid userId, bool isAdmin, CancellationToken ct)
        {
            var file = await _context.Files
                .FirstOrDefaultAsync(f => f.Id == id, ct)
                ?? throw new NotFoundException(nameof(StoredFile), id);

            if (!isAdmin && file.AuthorId != userId)
                throw new UnauthorizedAccessException();

            _context.Files.Remove(file);
            await _context.SaveChangesAsync(ct);

            await DeleteObjectsAsync([file]);
        }

        public async Task<IEnumerable<FileLabelDto>> UpdateLabelsAsync(Guid id, FileLabelsUpdateDto dto, Guid userId, bool isAdmin)
        {
            var file = await _context.Files
                .Include(f => f.Labels)
                .FirstOrDefaultAsync(f => f.Id == id)
                ?? throw new NotFoundException(nameof(StoredFile), id);

            if (!isAdmin && file.AuthorId != userId)
                throw new UnauthorizedAccessException();

            var labels = await ResolveLabelsAsync(dto.LabelIds);

            var toRemove = file.Labels
                .Where(r => !dto.LabelIds.Contains(r.FileLabelId))
                .ToList();
            _context.FileFileLabelMTMTable.RemoveRange(toRemove);

            var existingIds = file.Labels.Select(r => r.FileLabelId).ToHashSet();
            foreach (var label in labels.Where(l => !existingIds.Contains(l.Id)))
            {
                file.Labels.Add(new FileFileLabelMTMRelation { FileLabelId = label.Id });
            }

            await _context.SaveChangesAsync();
            return labels.Select(l => new FileLabelDto(l.Id, l.Name, l.HexColor));
        }

        public async Task<IEnumerable<UserSummaryDto>> GetAccessAsync(Guid id, Guid userId, bool isAdmin)
        {
            var file = await LoadManagedFileAsync(id, userId, isAdmin);
            return await LoadAccessUsersAsync(file.Id);
        }

        public async Task<IEnumerable<UserSummaryDto>> UpdateAccessAsync(Guid id, FileAccessUpdateDto dto, Guid userId, bool isAdmin)
        {
            var file = await LoadManagedFileAsync(id, userId, isAdmin);

            var addIds = dto.Add.Distinct().ToList();
            var removeIds = dto.Remove.Distinct().ToHashSet();
            var newIds = new List<Guid>();

            if (addIds.Count > 0)
            {
                var users = await _context.Users
                    .Where(u => addIds.Contains(u.Id))
                    .ToListAsync();

                if (users.Count != addIds.Count)
                {
                    var missing = addIds.Except(users.Select(u => u.Id)).First();
                    throw new NotFoundException(nameof(User), missing);
                }

                foreach (var target in users)
                {
                    if (!await CanGrantAccessAsync(file, target.Id))
                        throw new BadRequestException("The user does not have access to this file view.");
                }

                var existingIds = file.PermitedUsers.Select(r => r.UserId).ToHashSet();
                newIds = addIds.Where(targetId => targetId != file.AuthorId && !existingIds.Contains(targetId)).ToList();
                foreach (var targetId in newIds)
                {
                    file.PermitedUsers.Add(new FileAccessMTMRelation { UserId = targetId });
                }
            }

            if (removeIds.Count > 0)
            {
                var toRemove = file.PermitedUsers.Where(r => removeIds.Contains(r.UserId)).ToList();
                _context.FileAccessMTMTable.RemoveRange(toRemove);
            }

            await _context.SaveChangesAsync();

            // a public file was already visible to them
            if (!file.IsPublic)
            {
                await _notificationsService.NotifyAsync(
                    NotificationTypeNames.FileShared, newIds.Except(removeIds), userId, file.Id,
                    new NotificationItem
                    {
                        ResourceType = NotificationResourceType.File, ResourceId = file.Id, Name = file.OldFileName,
                        AssignmentId = file.AssignmentId ?? file.Message?.AssignmentId, ProjectId = file.ProjectId
                    });
            }

            return await LoadAccessUsersAsync(file.Id);
        }

        private static StoredFile CreateEntity(IFormFile file, Guid authorId)
        {
            if (file.Length == 0) throw new BadRequestException("The file is empty.");
            if (file.Length > MaxFileSizeBytes) throw new BadRequestException($"The file exceeds {MaxFileSizeBytes / (1024 * 1024)} MB.");

            var name = Path.GetFileName(file.FileName)?.Trim();
            if (string.IsNullOrEmpty(name) || name.Length > 255 || name.Any(char.IsControl))
                throw new BadRequestException("Invalid file name.");

            var id = Guid.NewGuid();
            return new StoredFile
            {
                Id = id,
                OldFileName = name,
                SizeBytes = file.Length,
                FilePath = $"files/{id:N}",   // generated by us, never built from the client's filename
                AuthorId = authorId,
                IsPublic = true
            };
        }

        private static string ThumbnailKey(Guid fileId) => $"thumbnails/{fileId:N}";

        // name ends with ".a" OR ".b" OR ... (or none of them, when expected is false)
        private static Expression<Func<StoredFile, bool>> HasExtension(IEnumerable<string> extensions, bool expected)
        {
            Expression<Func<StoredFile, string>> name = f => f.OldFileName.ToLower();
            var endsWith = typeof(string).GetMethod(nameof(string.EndsWith), [typeof(string)])!;

            var matches = extensions
                .Select(e => (Expression)Expression.Call(name.Body, endsWith, Expression.Constant("." + e.ToLowerInvariant())))
                .Aggregate(Expression.OrElse);

            return Expression.Lambda<Func<StoredFile, bool>>(expected ? matches : Expression.Not(matches), name.Parameters);
        }

        private async Task PutObjectAsync(IFormFile file, string key, CancellationToken ct)
        {
            await using var stream = file.OpenReadStream();
            await _s3.PutObjectAsync(new PutObjectRequest
            {
                BucketName = _options.BucketName,
                Key = key,
                InputStream = stream,
                ContentType = "application/octet-stream",
                AutoCloseStream = false
            }, ct);
        }

        private async Task<GetObjectResponse> GetObjectAsync(StoredFile file, string key, CancellationToken ct)
        {
            try
            {
                return await _s3.GetObjectAsync(_options.BucketName, key, ct);
            }
            catch (AmazonS3Exception ex) when (ex.StatusCode == HttpStatusCode.NotFound)
            {
                throw new NotFoundException(nameof(StoredFile), file.Id);
            }
        }

        private async Task<StoredFile> LoadReadableFileAsync(Guid id, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct)
        {
            var file = await _context.Files.AsNoTracking()
                .FirstOrDefaultAsync(f => f.Id == id, ct)
                ?? throw new NotFoundException(nameof(StoredFile), id);

            if (!await CanReadAsync(file, userId, isStandardUser, isAdmin, ct))
                throw new UnauthorizedAccessException();

            return file;
        }

        private static IQueryable<StoredFile> ApplyReadAccess(
            IQueryable<StoredFile> files, Guid userId, bool isStandardUser, bool isAdmin)
        {
            if (isAdmin)
                return files;

            if (!isStandardUser)
            {
                return files.Where(f =>
                    f.AuthorId == userId
                    || f.IsPublic
                    || f.PermitedUsers.Any(p => p.UserId == userId));
            }

            return files.Where(f =>
                f.AuthorId == userId
                || (
                    (f.IsPublic || f.PermitedUsers.Any(p => p.UserId == userId))
                    && (
                        (f.ProjectId == null && f.AssignmentId == null && f.MessageId == null)
                        || (f.ProjectId != null && f.Project!.TeamMembers.Any(tm => tm.UserId == userId))
                        || (f.AssignmentId != null && f.Assignment!.Project.TeamMembers.Any(tm => tm.UserId == userId))
                        || (f.MessageId != null && f.Message!.Assignment.Project.TeamMembers.Any(tm => tm.UserId == userId))
                    )
                ));
        }

        private async Task<bool> CanReadAsync(StoredFile file, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct)
        {
            if (isAdmin || file.AuthorId == userId)
                return true;

            var permitted = file.IsPublic
                || await _context.FileAccessMTMTable.AnyAsync(p => p.FileId == file.Id && p.UserId == userId, ct);
            if (!permitted)
                return false;

            if (!isStandardUser)
                return true;

            return await HasViewAccessAsync(file, userId, treatPrivilegedAsViewer: false, ct);
        }

        private async Task<StoredFile> LoadManagedFileAsync(Guid id, Guid userId, bool isAdmin)
        {
            var file = await _context.Files
                .Include(f => f.PermitedUsers)
                .Include(f => f.Assignment)
                .Include(f => f.Message)
                    .ThenInclude(m => m!.Assignment)
                .FirstOrDefaultAsync(f => f.Id == id)
                ?? throw new NotFoundException(nameof(StoredFile), id);

            if (!isAdmin && file.AuthorId != userId)
                throw new UnauthorizedAccessException();

            return file;
        }

        private async Task<List<UserSummaryDto>> LoadAccessUsersAsync(Guid fileId)
        {
            var users = await _context.FileAccessMTMTable
                .AsNoTracking()
                .Where(r => r.FileId == fileId)
                .Select(r => r.User)
                .ToListAsync();

            return users.Select(u => u.ToSummaryDto()).ToList();
        }

        private async Task<bool> CanGrantAccessAsync(StoredFile file, Guid targetUserId)
        {
            return await HasViewAccessAsync(file, targetUserId, treatPrivilegedAsViewer: true);
        }

        private async Task<bool> HasViewAccessAsync(
            StoredFile file, Guid userId, bool treatPrivilegedAsViewer, CancellationToken ct = default)
        {
            if (treatPrivilegedAsViewer && await IsPrivilegedViewerAsync(userId, ct))
                return true;

            if (file.ProjectId == null && file.AssignmentId == null && file.MessageId == null)
                return true;

            var projectId = file.ProjectId
                ?? file.Assignment?.ProjectId
                ?? file.Message?.Assignment.ProjectId;

            if (projectId == null && file.AssignmentId != null)
            {
                projectId = await _context.Assignments
                    .Where(a => a.Id == file.AssignmentId)
                    .Select(a => (Guid?)a.ProjectId)
                    .FirstOrDefaultAsync(ct);
            }

            if (projectId == null && file.MessageId != null)
            {
                projectId = await _context.Messages
                    .Where(m => m.Id == file.MessageId)
                    .Select(m => (Guid?)m.Assignment.ProjectId)
                    .FirstOrDefaultAsync(ct);
            }

            return projectId != null
                && await _context.Projects.AnyAsync(
                    p => p.Id == projectId && p.TeamMembers.Any(tm => tm.UserId == userId), ct);
        }

        private async Task<bool> IsPrivilegedViewerAsync(Guid userId, CancellationToken ct)
        {
            return await (
                from userRole in _context.UserRoles
                join role in _context.Roles on userRole.RoleId equals role.Id
                where userRole.UserId == userId
                    && (role.Name == AppRoles.Admin || role.Name == AppRoles.Manager)
                select role.Name
            ).AnyAsync(ct);
        }

        private async Task<List<FileLabel>> ResolveLabelsAsync(IEnumerable<Guid>? labelIds, CancellationToken ct = default)
        {
            var ids = labelIds?.Distinct().ToList() ?? [];
            if (ids.Count == 0) return [];

            var labels = await _context.FileLabels
                .Where(l => ids.Contains(l.Id))
                .ToListAsync(ct);

            if (labels.Count != ids.Count)
            {
                var missing = ids.Except(labels.Select(l => l.Id)).First();
                throw new NotFoundException(nameof(FileLabel), missing);
            }

            return labels;
        }

        private static FileDto ToDto(StoredFile file, IEnumerable<FileLabel> labels) =>
            new(
                file.Id,
                file.OldFileName,
                file.SizeBytes,
                file.CreatedAt,
                file.AuthorId,
                file.IsPublic,
                file.Description,
                file.ProjectId ?? file.Assignment?.ProjectId ?? file.Message?.Assignment?.ProjectId,
                file.AssignmentId,
                file.MessageId,
                labels.Select(l => new FileLabelDto(l.Id, l.Name, l.HexColor)));
    }
}
