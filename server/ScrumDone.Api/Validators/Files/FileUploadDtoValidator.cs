using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public class FileUploadDtoValidator : AbstractValidator<FileUploadDto>
    {
        public FileUploadDtoValidator()
        {
            // Assignment files may also carry ProjectId; the service fills it from the task.
            RuleFor(x => x.Description).MaximumLength(500);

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