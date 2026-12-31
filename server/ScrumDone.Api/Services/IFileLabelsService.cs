using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Services
{
    public interface IFileLabelsService
    {
        Task<IEnumerable<FileLabelDto>> GetFileLabelsAsync();
        Task<FileLabelDto> CreateFileLabelAsync(FileLabelCreateDto dto);
        Task<FileLabelDto> UpdateFileLabelAsync(Guid id, FileLabelUpdateDto dto);
        Task DeleteFileLabelAsync(Guid id);
    }
}
