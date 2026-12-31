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
        }

    }
}