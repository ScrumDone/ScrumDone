using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Amazon.S3.Model;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Users;
using StoredFile = ScrumDone.Api.Data.File;   // avoids a clash with System.IO.File

namespace ScrumDone.Api.Services
{
    public interface IFilesService
    {
        Task<FileDto> UploadAsync(FileUploadDto dto, Guid userId, CancellationToken ct);
        Task<PagedResultDto<FileDto>> ListAsync(FilesQueryDto query, Guid userId, bool isStandardUser, bool isAdmin);
        Task<(GetObjectResponse Object, string Name)> DownloadAsync(Guid id, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct);
        Task<GetObjectResponse> DownloadThumbnailAsync(Guid id, Guid userId, bool isStandardUser, bool isAdmin, CancellationToken ct);
        Task SaveMessageWithFilesAsync(Message message, IReadOnlyList<IFormFile> files, CancellationToken ct);
        Task DeleteObjectsAsync(IEnumerable<StoredFile> files);
        Task<FileDto> UpdateAsync(Guid id, FileUpdateDto dto, Guid userId, bool isAdmin);
        Task RemoveAsync(Guid id, Guid userId, bool isAdmin, CancellationToken ct);
        Task<IEnumerable<FileLabelDto>> UpdateLabelsAsync(Guid id, FileLabelsUpdateDto dto, Guid userId, bool isAdmin);
        Task<IEnumerable<UserSummaryDto>> GetAccessAsync(Guid id, Guid userId, bool isAdmin);
        Task<IEnumerable<UserSummaryDto>> UpdateAccessAsync(Guid id, FileAccessUpdateDto dto, Guid userId, bool isAdmin);
    }
}
