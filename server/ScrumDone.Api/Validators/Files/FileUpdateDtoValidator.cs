using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public sealed class FileUpdateDtoValidator : AbstractValidator<FileUpdateDto>
    {
        public FileUpdateDtoValidator()
        {
            RuleFor(x => x.Description)
                .MaximumLength(500)
                .When(x =>
                    x.SetProperties.Contains(nameof(FileUpdateDto.Description)));

            RuleFor(x => x.IsPublic)
                .NotNull()
                .When(x =>
                    x.SetProperties.Contains(nameof(FileUpdateDto.IsPublic)));
        }
    }
}
