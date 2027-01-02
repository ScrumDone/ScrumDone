using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Services
{
    public class FileLabelsService : IFileLabelsService
    {
        private const int MaxLabels = 50;
        private readonly AppDbContext _context;

        public FileLabelsService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<FileLabelDto>> GetFileLabelsAsync()
        {
            var labels = await _context.FileLabels
                .AsNoTracking()
                .OrderBy(l => l.Name)
                .ToListAsync();

            return labels.Select(l => l.ToDto());
        }

        public async Task<FileLabelDto> CreateFileLabelAsync(FileLabelCreateDto dto)
        {
            if (await _context.FileLabels.CountAsync() >= MaxLabels)
                throw new ConflictException("Maximum number of labels reached");

            var normalizedName = dto.Name.Trim();

            if (await _context.FileLabels.AnyAsync(l => l.Name.ToLower() == normalizedName.ToLower()))
                throw new ConflictException("There is already a label with this name");

            if (dto.HexColor == null)
            {
                var usedColors = await _context.FileLabels
                    .Select(l => l.HexColor)
                    .Distinct()
                    .ToListAsync();

                dto.HexColor = ColorHelper.HighlyDistinctColors
                    .FirstOrDefault(c => !usedColors.Contains(c))
                    ?? ColorHelper.HighlyDistinctColors.Shuffle().FirstOrDefault();
            }

            var label = new FileLabel
            {
                Id = Guid.NewGuid(),
                Name = normalizedName,
                HexColor = dto.HexColor!,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };

            await _context.FileLabels.AddAsync(label);
            await _context.SaveChangesAsync();

            return label.ToDto();
        }

        public async Task<FileLabelDto> UpdateFileLabelAsync(Guid id, FileLabelUpdateDto dto)
        {
            var label = await _context.FileLabels.FirstOrDefaultAsync(l => l.Id == id)
                ?? throw new NotFoundException(nameof(FileLabel), id);

            if (dto.SetProperties.Contains(nameof(dto.Name)))
            {
                var normalizedName = dto.Name!.Trim();

                if (await _context.FileLabels.AnyAsync(l => l.Name.ToLower() == normalizedName.ToLower() && l.Id != id))
                    throw new ConflictException("There is already a label with this name");

                label.Name = normalizedName;
            }

            if (dto.SetProperties.Contains(nameof(dto.HexColor)))
                label.HexColor = dto.HexColor!;

            label.UpdatedAt = DateTimeOffset.UtcNow;
            await _context.SaveChangesAsync();

            return label.ToDto();
        }

        public async Task DeleteFileLabelAsync(Guid id)
        {
            var label = await _context.FileLabels.FirstOrDefaultAsync(l => l.Id == id)
                ?? throw new NotFoundException(nameof(FileLabel), id);

            var links = await _context.FileFileLabelMTMTable
                .Where(r => r.FileLabelId == id)
                .ToListAsync();

            _context.FileFileLabelMTMTable.RemoveRange(links);
            _context.FileLabels.Remove(label);
            await _context.SaveChangesAsync();
        }
    }
}
