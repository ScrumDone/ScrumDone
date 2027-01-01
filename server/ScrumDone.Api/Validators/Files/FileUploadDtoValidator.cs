using FluentValidation;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Services;

namespace ScrumDone.Api.Validators.Files
{
    public class FileUploadDtoValidator : AbstractValidator<FileUploadDto>
    {
        public FileUploadDtoValidator()
        {
            // Assignment files may also carry ProjectId; the service fills it from the task.
            RuleFor(x => x.Description).MaximumLength(500);

            RuleFor(x => x.Thumbnail)
                .Must(t => t!.Length > 0 && t.Length <= FilesService.MaxThumbnailSizeBytes)
                .When(x => x.Thumbnail != null)
                .WithMessage($"The thumbnail must not be empty or exceed {FilesService.MaxThumbnailSizeBytes / 1024} KB.");

            RuleFor(x => x.MessageId)
                .NotEqual(Guid.Empty)
                .When(x => x.MessageId != null);

            RuleForEach(x => x.LabelIds)
                .NotEqual(Guid.Empty);

            RuleFor(x => x.LabelIds)
                .Must(ids => ids.Distinct().Count() == ids.Count())
                .Must(ids => ids.Count() <= 20);
        }

    }
}