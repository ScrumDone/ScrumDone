using FluentValidation;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Validators.Reports
{
    public sealed class GetReportsQueryValidator : AbstractValidator<GetReportsQuery>
    {
        public GetReportsQueryValidator()
        {
            RuleFor(x => x.CreatedAtFrom)
                .LessThanOrEqualTo(x => x.CreatedAtTo)
                .When(x => x.CreatedAtFrom is not null && x.CreatedAtTo is not null);

            RuleFor(x => x.Page)
                .GreaterThanOrEqualTo(1);

            RuleFor(x => x.Limit)
                .InclusiveBetween(1, 100);
        }
    }
}
