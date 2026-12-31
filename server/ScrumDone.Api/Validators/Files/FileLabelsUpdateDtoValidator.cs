using FluentValidation;
using ScrumDone.Api.DTOs.Files;

namespace ScrumDone.Api.Validators.Files;

public sealed class FileLabelsUpdateDtoValidator : AbstractValidator<FileLabelsUpdateDto>
{
    public const int MaxLabels = 20;

    public FileLabelsUpdateDtoValidator()
    {
        RuleForEach(x => x.LabelIds)
            .NotEqual(Guid.Empty);

        RuleFor(x => x.LabelIds)
            .Must(ids => ids.Distinct().Count() == ids.Count);

        RuleFor(x => x.LabelIds)
            .Must(ids => ids.Count <= MaxLabels);
    }
}
