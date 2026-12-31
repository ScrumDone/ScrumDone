using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files
{
    public sealed class FileLabelCreateDtoValidator : AbstractValidator<FileLabelCreateDto>
    {
        public FileLabelCreateDtoValidator()
        {
            RuleFor(x => x.Name)
                .NotEmpty()
                .MaximumLength(200);

            RuleFor(x => x.HexColor)
                .Matches("^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$")
                .When(x => x.HexColor is not null);
        }
    }
}
