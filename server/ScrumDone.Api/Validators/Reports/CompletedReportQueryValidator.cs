using FluentValidation;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Validators.Projects
{
    public sealed class CompletedReportQueryValidator : AbstractValidator<CompletedReportQuery>
    {
        public CompletedReportQueryValidator()
        {
            

            RuleFor(x => x.From)
                .LessThanOrEqualTo(x => x.To)
                .When(x => x.From is not null && x.To is not null);
        }
    }
}
