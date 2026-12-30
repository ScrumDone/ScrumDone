using FluentValidation;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Validators.Reports
{
    public sealed class SprintsReportQueryValidator : AbstractValidator<SprintsReportQuery>
    {
        public SprintsReportQueryValidator()
        {
            RuleFor(x => x.nPastSprints)
                .GreaterThan(0);
        }
    }
}
