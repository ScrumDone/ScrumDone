using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public sealed class FileLabelUpdateDtoValidator : AbstractValidator<FileLabelUpdateDto>
    {
        public FileLabelUpdateDtoValidator()
        {
            RuleFor(x => x.Name)
                .NotEmpty()
                .MaximumLength(200)
                .When(x =>
                    x.SetProperties.Contains(nameof(FileLabelUpdateDto.Name)));

            RuleFor(x => x.HexColor)
                .NotEmpty()
                .Matches("^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
                .When(x =>
                    x.SetProperties.Contains(nameof(FileLabelUpdateDto.HexColor)));
        }
    }
}
