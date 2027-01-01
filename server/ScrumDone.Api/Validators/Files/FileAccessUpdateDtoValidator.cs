using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files;

public sealed class FileAccessUpdateDtoValidator : AbstractValidator<FileAccessUpdateDto>
{
    public const int MaxUsers = 100;

    public FileAccessUpdateDtoValidator()
    {
        RuleFor(x => x.Add).NotNull();
        RuleFor(x => x.Remove).NotNull();

        RuleForEach(x => x.Add)
            .NotEqual(Guid.Empty);

        RuleForEach(x => x.Remove)
            .NotEqual(Guid.Empty);

        RuleFor(x => x.Add)
            .Must(ids => ids.Distinct().Count() == ids.Count)
            .Must(ids => ids.Count <= MaxUsers)
            .When(x => x.Add != null);

        RuleFor(x => x.Remove)
            .Must(ids => ids.Distinct().Count() == ids.Count)
            .Must(ids => ids.Count <= MaxUsers)
            .When(x => x.Remove != null);

        RuleFor(x => x)
            .Must(x => !x.Add.Intersect(x.Remove).Any())
            .When(x => x.Add != null && x.Remove != null)
            .WithMessage("The same user cannot be added and removed in one request.");
    }
}
