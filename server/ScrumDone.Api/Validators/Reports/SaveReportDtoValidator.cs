using FluentValidation;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Validators.Reports
{
    public sealed class SaveReportDtoValidator : AbstractValidator<SaveReportDto>
    {
        public SaveReportDtoValidator()
        {
            RuleFor(x => x.Name)
                .NotEmpty()
                .MaximumLength(50)
                .When(x => x.Name is not null);
        }
    }
}
